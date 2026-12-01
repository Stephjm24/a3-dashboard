"use client";

import { useActionState } from "react";
import { restoreVersion } from "../../actions";

export function RestoreForm({ id, version, baseVersion }: { id: string; version: number; baseVersion: number }) {
  const [state, action, pending] = useActionState(restoreVersion, {});
  return (
    <form action={action}>
      <input type="hidden" name="a3Id" value={id} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="baseVersion" value={baseVersion} />
      <button disabled={pending} className="rounded-md bg-slate-900 px-3 py-1 text-xs font-medium text-white">
        Restore as v{baseVersion + 1}
      </button>
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}
