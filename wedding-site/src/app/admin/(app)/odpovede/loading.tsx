import { RowsBone, SkeletonPage, ToolbarBone } from "@/components/admin/Skeletons";

/** Odpovede while they load: the toolbar and the answer cards. */
export default function AnswersLoading() {
  return (
    <SkeletonPage title="Odpovede" sub={2}>
      <ToolbarBone chips={4} buttons={2} />
      <RowsBone rows={6} lines={2} />
    </SkeletonPage>
  );
}
