import { Bone, CardBone, FactsBone, LinesBone, SkeletonPage } from "@/components/admin/Skeletons";

/** Ubytovanie while it loads: the numbers, the overview and the collapsed groups. */
export default function LodgingLoading() {
  return (
    <SkeletonPage title="Ubytovanie" actions={2}>
      <CardBone>
        <FactsBone n={5} />
      </CardBone>
      <CardBone title="Prehľad ubytovania" icon="bed" description={2}>
        <Bone className="h-2.5 w-full rounded-full" />
        <LinesBone n={3} />
      </CardBone>
      <CardBone title="Kto spí kde" icon="people" description={2}>
        <Bone className="h-11 w-full rounded-lg md:h-8" />
        <LinesBone n={6} tall />
      </CardBone>
    </SkeletonPage>
  );
}
