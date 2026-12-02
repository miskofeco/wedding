import { RowsBone, SkeletonPage, ToolbarBone } from "@/components/admin/Skeletons";

/** Pozvaní while they load: the toolbar and the invitation cards with their reminder line. */
export default function InvitesLoading() {
  return (
    <SkeletonPage title="Pozvaní">
      <ToolbarBone chips={4} buttons={3} select />
      <RowsBone rows={5} lines={2} footerEvery={1} />
    </SkeletonPage>
  );
}
