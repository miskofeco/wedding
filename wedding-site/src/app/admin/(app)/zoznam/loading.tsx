import { Bone, CardBone, FactsBone, LinesBone, RowsBone, SkeletonPage } from "@/components/admin/Skeletons";

/** Hostia a kuchyňa while it loads: the numbers, the dining overview and the guest list. */
export default function GuestsLoading() {
  return (
    <SkeletonPage title="Hostia a kuchyňa" actions={2}>
      <CardBone>
        <FactsBone n={5} />
      </CardBone>
      <CardBone title="Prehľad stravovania" icon="chef" description={2}>
        <Bone className="h-2.5 w-full rounded-full" />
        <LinesBone n={3} />
      </CardBone>
      <CardBone title="Všetci hostia" icon="people" description={1}>
        <Bone className="h-11 w-full rounded-lg md:h-8" />
        <RowsBone rows={4} lines={1} />
      </CardBone>
    </SkeletonPage>
  );
}
