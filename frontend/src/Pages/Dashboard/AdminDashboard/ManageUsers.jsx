import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import useAxiosSecure from "../../../Hooks/useAxiosSecure";

const roleBadge = (role) => {
  if (role === "admin") return "badge-error";
  if (role === "worker") return "badge-info";
  return "badge-success";
};

const ManageUsers = () => {
  const axiosSecure = useAxiosSecure();
  const [searchParams] = useSearchParams();
  const [role, setRole] = useState("all");

  useEffect(() => {
    const r = searchParams.get("role");
    setRole(r && ["citizen", "worker", "admin"].includes(r) ? r : "all");
  }, [searchParams]);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-users", role],
    queryFn: async () => {
      const res = await axiosSecure.get("/users", { params: role !== "all" ? { role } : {} });
      return res.data;
    },
  });

  const users = data?.users || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <h2 className="text-2xl font-extrabold">Users</h2>
        <select className="select select-bordered" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="all">All Roles</option>
          <option value="citizen">Citizens</option>
          <option value="worker">Workers</option>
          <option value="admin">Admins</option>
        </select>
      </div>

      {isLoading ? (
        <div className="flex justify-center items-center h-64">
          <span className="loading loading-spinner loading-lg text-primary"></span>
        </div>
      ) : users.length === 0 ? (
        <div className="bg-base-100 rounded-2xl p-12 text-center border border-base-200">
          <p className="text-base-content/50 italic">No users found.</p>
        </div>
      ) : (
        <div className="overflow-x-auto bg-base-100 rounded-2xl shadow-md border border-base-200">
          <table className="table">
            <thead>
              <tr>
                <th>User</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Role</th>
                <th>Status</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="font-bold">
                    <Link to={`/dashboard/admin/users/${u.id}`} state={{ from: `/dashboard/admin/users${role !== "all" ? `?role=${role}` : ""}` }} className="link link-primary">{u.name}</Link>
                  </td>
                  <td>{u.email}</td>
                  <td>{u.phone || "—"}</td>
                  <td>
                    <span className={`badge badge-sm text-white uppercase ${roleBadge(u.role)}`}>{u.role}</span>
                  </td>
                  <td>
                    {u.is_removed ? <span className="badge badge-error badge-sm text-white">Removed</span> : <span className="badge badge-success badge-sm text-white">Active</span>}
                  </td>
                  <td>{u.created_at ? new Date(u.created_at).toLocaleDateString() : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default ManageUsers;
