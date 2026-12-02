import { Bone, CardBone, LinesBone, SkeletonPage } from "@/components/admin/Skeletons";

/** Prehľad while it loads: the six number tiles, the charts and the short lists. */
export default function OverviewLoading() {
  return (
    <SkeletonPage title="Prehľad" actions={1}>
      <div aria-hidden="true" className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 2xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className={i === 0 ? "flex min-h-38 flex-col gap-3 rounded-xl bg-sidebar p-4" : "flex min-h-38 flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/[0.07]"}>
            <div className="flex items-start justify-between">
              <Bone ink={i === 0} className="h-3 w-16" />
              <Bone ink={i === 0} className="size-8 rounded-[10px]" />
            </div>
            <Bone ink={i === 0} className="h-9 w-14" />
            <Bone ink={i === 0} className="mt-auto h-2.5 w-24" />
          </div>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-3">
        <CardBone title="Priebeh odpovedí" icon="trend" description={1} className="md:col-span-2">
          <Bone className="h-52 w-full rounded-lg" />
        </CardBone>
        <CardBone title="Pozvánky" icon="pie" description={1}>
          <div className="flex items-center gap-6">
            <Bone className="size-32 shrink-0 rounded-full" />
            <div className="flex flex-1 flex-col gap-3">
              <Bone className="h-3 w-full" />
              <Bone className="h-3 w-4/5" />
              <Bone className="h-3 w-3/5" />
            </div>
          </div>
        </CardBone>
        <CardBone title="Rozdelenie hostí" icon="bars" description={1}>
          <Bone className="h-3 w-full rounded-full" />
          <Bone className="h-3 w-5/6 rounded-full" />
        </CardBone>
        <CardBone title="Posledné odpovede" icon="answers">
          <LinesBone n={4} tall />
        </CardBone>
        <CardBone title="Ešte neodpovedali" icon="clock">
          <LinesBone n={3} tall />
        </CardBone>
      </div>
    </SkeletonPage>
  );
}
