import React from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Swal from "sweetalert2";
import useAxiosSecure from "../../../Hooks/useAxiosSecure";
import useAuth from "../../../Hooks/useAuth";

const UserProfile = () => {
  const { id } = useParams();
  const axiosSecure = useAxiosSecure();
  const { user: currentUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["admin-user", id],
    queryFn: async () => {
      const res = await axiosSecure.get(`/users/${id}`);
      return res.data;
    },
  });

  const role = data?.user?.role;
  const backTo =
    role === "citizen" || role === "worker"
      ? `/dashboard/admin/users?role=${role}`
      : location.state?.from || "/dashboard/admin/users";

  const removeMutation = useMutation({
    mutationFn: async () => {
      const res = await axiosSecure.patch(`/users/${id}/remove`);
      return res.data;
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["admin-user", id] });
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["workers"] });
      Swal.fire({ icon: "success", title: "Removed", text: res.message || "User removed." });
    },
    onError: (err) => {
      Swal.fire({ icon: "error", title: "Failed", text: err.response?.data?.message || "Could not remove user." });
    },
  });

  const handleRemove = () => {
    const u = data?.user;
    if (!u) return;
    Swal.fire({
      title: `Remove ${u.role}?`,
      text: "They will not be able to log in, and citizens cannot register again with this email.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      confirmButtonText: "Yes, remove",
    }).then((r) => { if (r.isConfirmed) removeMutation.mutate(); });
  };

  if (isLoading) return <div className="flex justify-center items-center h-64"><span className="loading loading-spinner loading-lg text-primary"></span></div>;
  const u = data?.user;
  const stats = data?.stats || {};
  if (!u) return <div className="p-8 text-center">User not found.</div>;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <button className="btn btn-ghost btn-sm" onClick={() => navigate(backTo)}>Back</button>
      <div className="bg-base-100 rounded-2xl shadow-md border border-base-200 p-8">
        <div className="flex items-center gap-4 mb-6">
          <div className="avatar placeholder">
            <div className="bg-primary text-white rounded-full w-16 h-16 flex items-center justify-center">
              <span className="text-xl font-bold leading-none">{(u.name || "U").charAt(0).toUpperCase()}</span>
            </div>
          </div>
          <div>
            <h2 className="text-2xl font-extrabold">{u.name}</h2>
            <p className="text-base-content/60">{u.email}</p>
            <div className="flex flex-wrap gap-2 mt-1">
              <span
                className={`badge text-white uppercase whitespace-nowrap ${
                  u.role === "admin"
                    ? "badge-error"
                    : u.role === "worker"
                    ? "badge-info"
                    : "badge-success"
                }`}
              >
                {u.role}
              </span>
              {u.is_chief_admin && (
                <span className="badge badge-warning text-neutral-900 font-semibold uppercase whitespace-nowrap">
                  Chief Admin
                </span>
              )}
              {u.is_removed && <span className="badge badge-error text-white whitespace-nowrap">Removed</span>}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="bg-base-200 rounded-xl p-4"><div className="text-sm opacity-60">Phone</div><div className="font-semibold">{u.phone || "—"}</div></div>
          <div className="bg-base-200 rounded-xl p-4"><div className="text-sm opacity-60">Joined</div><div className="font-semibold">{u.created_at ? new Date(u.created_at).toLocaleDateString() : "—"}</div></div>
          {u.role === "citizen" && <>
            <div className="bg-base-200 rounded-xl p-4"><div className="text-sm opacity-60">Total Reports</div><div className="font-semibold">{stats.total_reports ?? 0}</div></div>
            <div className="bg-base-200 rounded-xl p-4"><div className="text-sm opacity-60">Resolved Reports</div><div className="font-semibold">{stats.resolved_reports ?? 0}</div></div>
          </>}
          {u.role === "worker" && <>
            <div className="bg-base-200 rounded-xl p-4"><div className="text-sm opacity-60">Total Assignments</div><div className="font-semibold">{stats.total_assignments ?? 0}</div></div>
            <div className="bg-base-200 rounded-xl p-4"><div className="text-sm opacity-60">Completed</div><div className="font-semibold">{stats.completed_assignments ?? 0}</div></div>
          </>}
        </div>

        {!u.is_chief_admin && (u.role !== "admin" || currentUser?.is_chief_admin) && !u.is_removed && (
          <button className="btn btn-error text-white" onClick={handleRemove} disabled={removeMutation.isPending}>
            {removeMutation.isPending ? "Removing..." : `Remove ${u.role}`}
          </button>
        )}
        {u.is_removed && <p className="text-sm text-error">This account has been removed and cannot log in or re-register with the same email.</p>}
      </div>
    </div>
  );
};

export default UserProfile;
