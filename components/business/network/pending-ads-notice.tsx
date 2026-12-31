import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { countPendingAds } from "@/lib/network/queries";

/** On a sacco's or venue's overview: ads that can't play until they decide. */
export async function PendingAdsNotice({ businessId }: { businessId: string }) {
  const count = await countPendingAds(businessId);
  if (!count) return null;
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5">
      <div>
        <h2 className="text-base font-semibold text-foreground">{count === 1 ? "An advertiser wants your screens" : `${count} ads want your screens`}</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">Nothing plays, and you earn nothing from it, until you approve.</p>
      </div>
      <Link href="/business/advertisements/outside-ads" className={buttonVariants({ size: "pill" })}>Review</Link>
    </section>
  );
}
