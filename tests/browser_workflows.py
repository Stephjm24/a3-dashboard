"""Production-build regression journeys. Run against disposable synthetic data only."""
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Thread
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def pages(browser):
    with TemporaryDirectory() as out:
        subprocess.run([sys.executable, "scripts/pages_site.py", out], cwd=ROOT, check=True)
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=out))
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            url = f"http://127.0.0.1:{server.server_port}"
            pages_journey(browser, url)
            legacy_draft(browser, url)
        finally:
            server.shutdown()
            server.server_close()


def pages_journey(browser, url):
    ctx = browser.new_context()
    # Route the pinned CDN bytes through the test runner. Chromium still enforces SRI.
    def library(route):
        with urlopen(route.request.url, timeout=30) as response:
            route.fulfill(body=response.read(), content_type="application/javascript",
                          headers={"Access-Control-Allow-Origin": "*"})
    ctx.route("https://cdn.jsdelivr.net/**", library)
    tabs = [ctx.new_page(), ctx.new_page()]
    for tab in tabs:
        tab.goto(url)
        expect(tab.locator("#homeNew")).to_be_visible()
    for i, tab in enumerate(tabs):
        tab.locator("#homeNew").click()
        tab.locator("#f-title").fill(f"Draft {i}")
        expect(tab.locator("#status")).to_have_text("Saved in this browser")
    for tab in tabs:
        tab.reload()
        for title in ["Draft 0", "Draft 1"]:
            expect(tab.locator("[data-open]").filter(has_text=title).first).to_be_visible()
        tab.locator("[data-open]").filter(has_text="Draft 0").first.click()
        tab.locator("#modeEdit").click()
    for tab, text in zip(tabs, ["One revision", "Other revision"]):
        tab.locator("#f-title").fill(text)
        expect(tab.locator("#status")).to_contain_text(re.compile("Saved|preserved"))
    tab.reload()
    for title in ["One revision", "Other revision", "Draft 1"]:
        expect(tab.locator("[data-open]").filter(has_text=title).first).to_be_visible()
    tab.locator("[data-open]").filter(has_text="Late lab results").first.click()
    with tab.expect_download(timeout=60000) as event:
        tab.locator("#pdfBtn").click()
    assert Path(event.value.path()).read_bytes().startswith(b"%PDF")
    with tab.expect_download() as event:
        tab.locator("#textBtn").click()
    assert "Late lab results" in Path(event.value.path()).read_text()
    tab.locator("#modeEdit").click()
    section = tab.locator("details[data-k=background]")
    if not section.evaluate("el => el.open"):
        section.locator("summary").click()
    tab.locator("[data-p=background]").fill("Detailed process observation. " * 350)
    tab.locator("#pdfBtn").click()
    expect(tab.locator("#exportError")).to_contain_text("fit")
    ctx.close()


def legacy_draft(browser, url):
    ctx = browser.new_context()
    tab = ctx.new_page()
    draft = ctx.request.get(url + "/a3.json").json()
    draft["a3s"][0]["title"] = "Earlier browser draft"
    tab.add_init_script("if (!sessionStorage.seeded) { localStorage.setItem('a3wb-draft-v1', "
                        + json.dumps(json.dumps({"dirty": True, "store": draft}))
                        + "); sessionStorage.seeded = '1'; }")
    tab.goto(url)
    tab.locator("[data-open]").filter(has_text="Earlier browser draft").first.click()
    tab.locator("#modeEdit").click()
    # Simulate a failed storage transaction once. Retrying must persist the typed value.
    tab.evaluate("""() => {
        const put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function () {
            IDBObjectStore.prototype.put = put;
            this.transaction.abort();
        };
    }""")
    tab.locator("#f-title").fill("Recovered draft")
    expect(tab.locator("#status")).to_contain_text("not saved")
    tab.locator("#saveBtn").click()
    expect(tab.locator("#status")).to_have_text("Saved in this browser")
    tab.reload()
    expect(tab.locator("[data-open]").filter(has_text="Recovered draft").first).to_be_visible()
    ctx.close()


def sign_in(browser, email):
    ctx = browser.new_context()
    tab = ctx.new_page()
    invite = subprocess.check_output(["npm", "run", "--silent", "invite", "--", email],
                                     text=True, cwd=ROOT).strip().splitlines()[-1]
    tab.goto(invite)
    tab.get_by_label("Your name").fill("Synthetic tester")
    tab.get_by_role("button", name="Continue").click()
    expect(tab.get_by_label("Problem title")).to_be_visible()
    return ctx, tab


def app(browser):
    from uuid import uuid4
    user = f"audit-{uuid4()}@example.test"
    ctx, tab = sign_in(browser, user)
    tab.get_by_label("Problem title").fill("Synthetic workflow")
    tab.get_by_role("button", name="New A3").click()
    expect(tab.get_by_role("heading", name="Synthetic workflow")).to_be_visible()
    tab.wait_for_url(re.compile(r"/a3/[0-9a-f-]+$"))
    url = tab.url
    # Seed a historical v1 fixture only for the synthetic user created by this test.
    subprocess.run(["node", "--input-type=module", "-e", """
        import pg from "pg";
        const client = new pg.Client({connectionString: process.env.DATABASE_URL});
        await client.connect();
        try {
          const seeded = await client.query(
            `UPDATE a3_versions v SET document = jsonb_set(document, '{schemaVersion}', '1')
             FROM a3s a JOIN users u ON u.id = a.owner_id
             WHERE a.id = v.a3_id AND a.id = $1 AND u.email = $2 AND v.version = 1`,
            process.argv.slice(1));
          if (seeded.rowCount !== 1) throw new Error("Could not seed synthetic v1 fixture");
        } finally { await client.end(); }
    """, url.rsplit("/", 1)[1], user], check=True, cwd=ROOT)
    tab.reload()
    def edit(text, n):
        tab.locator("#background").get_by_role("button", name="Edit").click()
        tab.get_by_label("Business context").fill(text)
        tab.get_by_role("button", name=f"Save as v{n}").click()
        expect(tab.get_by_role("dialog")).to_have_count(0)
        expect(tab.get_by_role("link", name=f"v{n}", exact=True)).to_be_visible()
        expect(tab.locator("#background")).to_contain_text(text)
    edit("Version two", 2)
    stale = ctx.new_page()
    stale.goto(url + "/history/1")
    expect(stale.get_by_role("button", name="Restore as v3")).to_be_visible()
    editor = ctx.new_page()
    editor.goto(url)
    editor.locator("#background").get_by_role("button", name="Edit").click()
    editor.get_by_label("Business context").fill("Concurrent edit")
    edit("Version three", 3)
    editor.get_by_role("button", name="Save as v3").click()
    expect(editor.locator("p[role=alert]")).to_contain_text("saved somewhere else")
    stale.get_by_role("button", name="Restore as v3").click()
    expect(stale.locator("p[role=alert]")).to_contain_text("saved somewhere else")
    stale.reload()
    stale.get_by_role("button", name="Restore as v4").click()
    expect(stale.get_by_role("link", name="v4", exact=True)).to_be_visible()
    stale.get_by_role("button", name="Edit metrics").click()
    stale.get_by_role("button", name="Add a metric").click()
    stale.get_by_label("Name", exact=True).fill("Turnaround")
    stale.locator('input[type=file]').set_input_files({
        "name": "test.csv", "mimeType": "text/csv", "buffer": b"date,value\n2026-12-01,0.125\n"})
    stale.get_by_role("button", name="Replace values").click()
    stale.get_by_role("button", name="Save as v5").click()
    expect(stale.get_by_text(re.compile("latest 0.125"))).to_be_visible()
    second, other = sign_in(browser, f"other-{uuid4()}@example.test")
    for path in [url, url + "/history", url + "/history/1"]:
        other.goto(path)
        expect(other.get_by_text("404", exact=True)).to_be_visible()
    exported = subprocess.check_output(["npm", "run", "--silent", "user-data", "--", "export", user],
                                       text=True, cwd=ROOT)
    versions = json.loads(exported)["a3s"][0]["versions"]
    assert [v["document"]["schemaVersion"] for v in versions] == [1, 2, 2, 2, 2]
    assert len(versions) == 5 and versions[-1]["document"]["metrics"][0]["series"][0]["value"] == 0.125
    second.close()
    ctx.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        chrome = shutil.which("google-chrome") or shutil.which("chromium")
        browser = pw.chromium.launch(executable_path=chrome)
        {"pages": pages, "app": app}[sys.argv[1]](browser)
        browser.close()
