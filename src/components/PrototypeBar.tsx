import { listUsersForSwitcher, getSessionUser } from "@/lib/auth-context";
import { switchPrototypeUser } from "@/actions/session";

export async function PrototypeBar() {
  const users = await listUsersForSwitcher();
  const current = await getSessionUser();

  return (
    <div className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3 text-sm">
        <span className="font-medium text-zinc-700">Prototype user</span>
        <form action={switchPrototypeUser} className="flex items-center gap-2">
          <select
            name="userId"
            defaultValue={current?.id ?? ""}
            className="rounded border border-zinc-300 bg-white px-2 py-1"
          >
            <option value="" disabled>
              Select…
            </option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.email} ({u.role})
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded bg-zinc-900 px-3 py-1 text-white hover:bg-zinc-800"
          >
            Switch
          </button>
        </form>
        {current ? (
          <span className="text-zinc-500">
            Signed in as <span className="font-medium text-zinc-800">{current.email}</span>
          </span>
        ) : (
          <span className="text-amber-700">No user selected</span>
        )}
      </div>
    </div>
  );
}
