import { Bone, CardBone, SkeletonPage } from "@/components/admin/Skeletons";

/** Obsah webu while it loads: the part tabs and an editor card. */
export default function ContentLoading() {
  return (
    <SkeletonPage title="Obsah webu" sub={2} narrow>
      <div aria-hidden="true" className="flex h-12 gap-1 overflow-hidden rounded-full bg-muted p-0.5 md:h-9">
        {["w-24 bg-card", "w-28", "w-28", "w-32"].map((w, i) => (
          <Bone key={i} className={`h-full shrink-0 rounded-full ${w}`} />
        ))}
      </div>
      {[0, 1].map((i) => (
        <CardBone key={i}>
          <div className="flex gap-4">
            <Bone className="h-32 w-30 shrink-0 rounded-lg" />
            <div className="grid flex-1 grid-cols-3 content-start gap-3">
              {Array.from({ length: 6 }, (_, j) => (
                <Bone key={j} className="size-9 rounded-full" />
              ))}
            </div>
          </div>
          <Bone className="h-3 w-16" />
          <Bone className="h-11 w-full rounded-lg md:h-8" />
          <Bone className="h-3 w-20" />
          <Bone className="h-20 w-full rounded-lg" />
        </CardBone>
      ))}
    </SkeletonPage>
  );
}
