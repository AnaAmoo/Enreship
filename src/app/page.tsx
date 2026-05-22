import Link from "next/link";

export default function HomePage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Shipping money-flow prototype</h1>
      <p className="text-zinc-600">
        Use the role switcher above, then open a dashboard. Stripe runs in test mode; configure{" "}
        <code className="rounded bg-zinc-200 px-1">.env</code> from <code className="rounded bg-zinc-200 px-1">.env.example</code>.
      </p>
      <ul className="list-disc space-y-2 pl-6 text-blue-700">
        <li>
          <Link className="underline" href="/seller">
            Seller
          </Link>
        </li>
        <li>
          <Link className="underline" href="/depo">
            Depo owner
          </Link>
        </li>
        <li>
          <Link className="underline" href="/admin">
            Admin
          </Link>
        </li>
      </ul>
    </div>
  );
}
