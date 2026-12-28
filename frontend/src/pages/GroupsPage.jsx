import { useState } from "react";
import { useSelector } from "react-redux";
import { Plus } from "lucide-react";
import { useAcceptInvite, useGroups } from "../services/groupApi";
import GroupCard from "../features/group/components/GroupCard";
import CreateGroupModal from "../features/group/components/CreateGroup";
import Tab from "../shared/components/Tab";
import { LoadingPage } from "../shared/components/LoadingPage";
import Button from "@/shared/system/Button";


const GroupsPage = () => {
  const { user } = useSelector((s) => s.auth);
  const { data: groups = [], isLoading, error, refetch } = useGroups(user?._id);
  const acceptInvite = useAcceptInvite();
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
        <section className="space-y-6 animate-slide-in">
          <div className="flex items-center gap-4">
            <h2 className="text-sm font-black uppercase tracking-[0.3em] text-secondary-500">
              Pending Invites
            </h2>
            <div className="h-px flex-1 bg-secondary-100 dark:bg-secondary-900/30"></div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {pendingGroups.map((g) => (
              <div
                key={g._id}
                className="relative overflow-hidden rounded-[2.5rem] p-8 text-white shadow-2xl shadow-emerald-500/20 
                         bg-gradient-to-br from-emerald-500 to-teal-600 transition-transform hover:scale-[1.02]"
              >
                <div className="absolute -right-6 -bottom-6 opacity-20 text-white">
                  <Plus size={140} strokeWidth={1} />
                </div>

                <div className="relative z-10 space-y-4">
                  <div>
                    <h3 className="text-2xl font-black tracking-tighter capitalize">
                      {g.name}
                    </h3>
                    <p className="text-sm mt-1 opacity-90 font-medium">
                      {g.description ||
                        "You've been invited to join this budget group."}
                    </p>
                  </div>

                  <p className="text-xs font-black uppercase tracking-widest bg-white/10 w-fit px-3 py-1 rounded-full border border-white/10">
                    From:{" "}
                    {g.members.find((m) => m.userId === g.createdBy)?.email ||
                      "FinPal User"}
                  </p>

                  <div className="flex gap-3 pt-2">
                    <Button
                      onClick={() =>
                        acceptInvite.mutate({ groupId: g._id, reject: true })
                      }
                      variant="secondary"
                      size="sm"
                    >
                      Decline
                    </Button>
                    <Button onClick={() => acceptInvite.mutate(g._id)} size="sm">
                      Accept
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main Content Sections */}
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <Tab
            active={activeTab}
            onChange={setActiveTab}
            tabs={[
              { label: "My Groups", value: "owner" },
              { label: "Joined", value: "member" },
            ]}
          />
        </div>

        <section className="animate-fade-in">
          {activeTab === "owner" ? (
            createdGroups.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-7 bg-gray-50 dark:bg-gray-900/20 rounded-[3rem] border-2 border-dashed border-gray-200 dark:border-gray-800 text-center">
                <p className="text-xl font-bold text-gray-400">
                  You haven&apos;t created any groups yet.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8">
                {createdGroups.map((g) => (
                  <GroupCard key={g._id} group={g} isAdmin />
                ))}
              </div>
            )
          ) : memberGroups.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-7 bg-gray-50 dark:bg-gray-900/20 rounded-[3rem] border-2 border-dashed border-gray-200 dark:border-gray-800 text-center">
              <p className="text-xl font-bold text-gray-400">
                You haven&apos;t joined any groups yet.
              </p>
            </div>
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
