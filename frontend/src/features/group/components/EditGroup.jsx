import { useUpdateGroup } from "../../../services/groupApi";
import { GroupForm } from "./CreateGroup";

export function EditGroup({ group, onClose }) {
  const request = useUpdateGroup(group._id);
  return <GroupForm group={group} request={request} onClose={onClose} />;
}
