import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useGroup } from "../services/groupApi";
import { useSelector } from "react-redux";
import GroupHeader from "../features/group/components/GroupHeader";
import GroupSummary from "../features/group/components/GroupSummary";
import GroupMembers from "../features/group/components/GroupMembers";
import GroupTransactions from "../features/group/components/GroupTransactions";
import GroupActivityList from "../features/group/components/GroupActivityList";
import { SummaryEmailSwitch } from "../features/group/components/SummaryEmailSwitch";
import { Repayments } from "../features/accounts/components/Repayments";
import { LoadingPage } from "../shared/components/LoadingPage";

const GroupPage = () => {
  const { groupId } = useParams();
  const user = useSelector((s) => s.auth.user);
  const { data: group, isLoading, isError } = useGroup(groupId);
  const [isAdmin, setAdmin] = useState(false);

  useEffect(() => {
    if (user && group) {
      setAdmin(group?.createdBy === user?._id);
    }
  }, [group, user]);

  if (isLoading) {
    return <LoadingPage page="group" />;
  }

  if (isError || !group) {
    return (
      <div className="p-4 text-red-500">Failed to load group details.</div>
    );
  }

  return (
    <div className="space-y-6">
      <GroupHeader group={group} isAdmin={isAdmin} />
      <div className="fp-columns">
        <div>
          <GroupSummary groupId={groupId} />
          <div className="fp-ui"><Repayments groupId={groupId} /></div>
          <details className="fp-more">
            <summary>Members and invitations</summary>
            <GroupMembers members={group.members} owner={group.createdBy} isAdmin={isAdmin} groupId={groupId} />
          </details>
          <SummaryEmailSwitch groupId={groupId} />
        </div>
        <div>
          <GroupTransactions group={group} groupId={groupId} />
          <details className="fp-more">
            <summary>Group history</summary>
            <GroupActivityList groupId={groupId} />
          </details>
        </div>
      </div>
    </div>
  );
};

export default GroupPage;
