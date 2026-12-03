import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import Swal from "sweetalert2";
import { FaEye, FaEyeSlash, FaUserPlus } from "react-icons/fa";
import useAxiosSecure from "../../../Hooks/useAxiosSecure";
import useAuth from "../../../Hooks/useAuth";

const roleBadge = (role) => {
  if (role === "admin") return "badge-error";
  if (role === "worker") return "badge-info";
  return "badge-success";
};

const emptyAdminForm = {
  name: "",
  email: "",
  phone: "",
  password: "",
};

const ManageUsers = () => {
  const axiosSecure = useAxiosSecure();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const [searchParams] = useSearchParams();
  const [role, setRole] = useState("all");
  const [showAddAdmin, setShowAddAdmin] = useState(false);
  const [adminForm, setAdminForm] = useState(emptyAdminForm);
  const [showPassword, setShowPassword] = useState(false);

  const isChiefAdmin = Boolean(currentUser?.is_chief_admin);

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

  const createAdminMutation = useMutation({
    mutationFn: async () => {
      const res = await axiosSecure.post("/users/admins", adminForm);
      return res.data;
    },
    onSuccess: () => {
      setAdminForm(emptyAdminForm);
      setShowAddAdmin(false);
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      Swal.fire({
        position: "top-end",
        icon: "success",
        title: "Admin created successfully!",
        showConfirmButton: false,
        timer: 1500,
      });
    },
    onError: (error) => {
      Swal.fire({
        icon: "error",
        title: "Admin creation failed",
        text: error.response?.data?.message || "Something went wrong!",
      });
    },
  });

  const handleCreateAdmin = (e) => {
    e.preventDefault();
    createAdminMutation.mutate();
  };

  const users = data?.users || [];
  const canAddAdmin = isChiefAdmin && role === "admin";
  const shouldShowForm = canAddAdmin && showAddAdmin;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <h2 className="text-2xl font-extrabold">Users</h2>
        <div className="flex items-center gap-2">
          {canAddAdmin && (
            <button
              type="button"
              onClick={() => setShowAddAdmin((prev) => !prev)}
              className="btn btn-primary btn-sm text-white gap-1"
            >
              <FaUserPlus /> {showAddAdmin ? "Close" : "Add Admin"}
            </button>
          )}
          <select
            className="select select-bordered"
            value={role}
            onChange={(e) => {
              const nextRole = e.target.value;
              setRole(nextRole);
              if (nextRole !== "admin") setShowAddAdmin(false);
            }}
          >
            <option value="all">All Roles</option>
            <option value="citizen">Citizens</option>
            <option value="worker">Workers</option>
            <option value="admin">Admins</option>
          </select>
        </div>
      </div>

      {shouldShowForm && (
        <form
          onSubmit={handleCreateAdmin}
          className="bg-base-100 rounded-2xl shadow-md border border-base-200 p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold">Add New Admin</h3>
            <span className="badge badge-warning badge-sm font-semibold">Chief Admin Only</span>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="form-control">
              <span className="label-text mb-1">Name</span>
              <input
                required
                value={adminForm.name}
                onChange={(e) => setAdminForm({ ...adminForm, name: e.target.value })}
                className="input input-bordered w-full"
                placeholder="Admin name"
              />
            </label>

            <label className="form-control">
              <span className="label-text mb-1">Email</span>
              <input
                required
                type="email"
                value={adminForm.email}
                onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })}
                className="input input-bordered w-full"
                placeholder="admin@cityfix.test"
              />
            </label>

            <label className="form-control">
              <span className="label-text mb-1">Phone</span>
              <input
                required
                type="tel"
                value={adminForm.phone}
                onChange={(e) => setAdminForm({ ...adminForm, phone: e.target.value })}
                className="input input-bordered w-full"
                placeholder="01XXXXXXXXX"
              />
            </label>

            <label className="form-control">
              <span className="label-text mb-1">Password</span>
              <div className="relative">
                <input
                  required
                  type={showPassword ? "text" : "password"}
                  value={adminForm.password}
                  onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })}
                  className="input input-bordered w-full pr-10"
                  placeholder="Enter password"
                />
                {adminForm.password && (
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-base-content/50 hover:text-base-content cursor-pointer"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <FaEyeSlash /> : <FaEye />}
                  </button>
                )}
              </div>
            </label>
          </div>

          <button
            type="submit"
            disabled={createAdminMutation.isPending}
            className="btn btn-primary text-white"
          >
            {createAdminMutation.isPending ? "Creating..." : "Create Admin"}
          </button>
        </form>
      )}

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
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`badge badge-sm text-white uppercase whitespace-nowrap ${roleBadge(u.role)}`}>{u.role}</span>
                      {u.is_chief_admin && (
                        <span className="badge badge-warning text-neutral-900 badge-sm font-semibold uppercase whitespace-nowrap">Chief Admin</span>
                      )}
                    </div>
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
