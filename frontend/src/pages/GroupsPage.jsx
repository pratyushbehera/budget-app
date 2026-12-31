import { useState } from "react";
import { useSelector } from "react-redux";
import { Plus } from "lucide-react";
import { useGroups } from "../services/groupApi";
import GroupCard from "../features/group/components/GroupCard";
import { InviteCard } from "../features/group/components/InviteCard";
import { PeopleBalances } from "../features/group/components/PeopleBalances";
import CreateGroupModal from "../features/group/components/CreateGroup";
import Tab from "../shared/components/Tab";
import { LoadingPage } from "../shared/components/LoadingPage";


const GroupsPage = () => {
  const { user } = useSelector((s) => s.auth);
  const { data: groups = [], isLoading, error, refetch } = useGroups(user?._id);
  const [showCreate, setShowCreate] = useState(false);

  const [activeTab, setActiveTab] = useState("owner");

  if (isLoading) return <LoadingPage page="group" />;

  if (error) return <div className="fp-ui"><button className="secondary" onClick={() => refetch()}>Retry loading groups</button></div>;
  const pendingGroups = groups.filter((g) => {
    const member = g.members.find((m) => m.email === user?.email);
    return member && member.status === "pending";
  });

  const acceptedGroups = groups.filter((g) => {
    const member = g.members.find((m) => m.email === user?.email);
    return member && member.status === "accepted";
  });

  const createdGroups = acceptedGroups.filter((g) => g.createdBy === user?._id);
  const memberGroups = acceptedGroups.filter((g) => g.createdBy !== user?._id);

  return (
    <div className="min-h-screen max-w-7xl mx-auto py-12 px-4 sm:px-6 lg:px-8 space-y-6">
      <div className="fp-ui"><div className="heading">
        <h1>Money Groups</h1>
        <button onClick={() => setShowCreate(true)}><Plus />New group</button>
      </div></div>

      {/* PENDING INVITES */}
      {pendingGroups.length > 0 && (
        <section className="fp-ui fp-stack">
          <h2>Pending invites</h2>
          {pendingGroups.map(g => <InviteCard key={g._id} group={g} />)}
        </section>
      )}

      <PeopleBalances userId={user?._id} />

      {/* Main Content Sections */}
      <div className="space-y-5">
        <Tab
          label="Groups to show"
          active={activeTab}
          onChange={setActiveTab}
          tabs={[
            { label: "My groups", value: "owner" },
            { label: "Joined", value: "member" },
          ]}
        />

        <section className="animate-fade-in">
          {activeTab === "owner" ? (
            createdGroups.length === 0 ? (
              <div className="fp-ui"><div className="panel"><p>You haven&apos;t created any groups yet.</p></div></div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8">
                {createdGroups.map((g) => (
                  <GroupCard key={g._id} group={g} isAdmin />
                ))}
              </div>
            )
          ) : memberGroups.length === 0 ? (
            <div className="fp-ui"><div className="panel"><p>You haven&apos;t joined any groups yet.</p></div></div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8">
              {memberGroups.map((g) => (
                <GroupCard key={g._id} group={g} />
              ))}
            </div>
          )}
        </section>
      </div>

      {showCreate && <CreateGroupModal onClose={() => setShowCreate(false)} />}
    </div>
  );
};
export default GroupsPage;
