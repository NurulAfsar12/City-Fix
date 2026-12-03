import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Swal from "sweetalert2";
import { FaPlus } from "react-icons/fa";
import useAxiosSecure from "../../../Hooks/useAxiosSecure";

const emptyForm = {
  name: "",
  description: "",
  icon: "other",
};

const ManageCategories = () => {
  const axiosSecure = useAxiosSecure();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(emptyForm);

  const { data, isLoading } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const res = await axiosSecure.get("/categories");
      return res.data;
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await axiosSecure.post("/categories", form);
      return res.data;
    },
    onSuccess: () => {
      setForm(emptyForm);
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      Swal.fire({
        position: "top-end",
        icon: "success",
        title: "Category added!",
        showConfirmButton: false,
        timer: 1500,
      });
    },
    onError: (error) => {
      Swal.fire({
        icon: "error",
        title: "Failed",
        text: error.response?.data?.message || "Could not create category.",
      });
    },
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    createMutation.mutate();
  };

  const categories = data?.categories || [];

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-extrabold">Categories</h2>

      <form
        onSubmit={handleSubmit}
        className="bg-base-100 rounded-2xl shadow-md border border-base-200 p-6 space-y-4"
      >
        <h3 className="text-lg font-bold">Add Category</h3>
        <div className="grid gap-4 md:grid-cols-3">
          <label className="form-control">
            <span className="label-text mb-1">Name</span>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="input input-bordered w-full"
              placeholder="e.g. Traffic Signals"
            />
          </label>

          <label className="form-control">
            <span className="label-text mb-1">Icon</span>
            <select
              value={form.icon}
              onChange={(e) => setForm({ ...form, icon: e.target.value })}
              className="select select-bordered w-full"
            >
              <option value="road">Road</option>
              <option value="trash">Garbage / Trash</option>
              <option value="water">Water</option>
              <option value="bolt">Electricity / Bolt</option>
              <option value="drain">Drainage</option>
              <option value="lightbulb">Street Light</option>
              <option value="shield">Public Safety</option>
              <option value="other">Other</option>
            </select>
          </label>

          <label className="form-control">
            <span className="label-text mb-1">Description (optional)</span>
            <input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="input input-bordered w-full"
              placeholder="Short description..."
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={createMutation.isPending}
          className="btn btn-primary text-white gap-1"
        >
          <FaPlus /> {createMutation.isPending ? "Adding..." : "Add Category"}
        </button>
      </form>

      {isLoading ? (
        <div className="flex justify-center items-center h-64">
          <span className="loading loading-spinner loading-lg text-primary"></span>
        </div>
      ) : categories.length === 0 ? (
        <div className="bg-base-100 rounded-2xl p-12 text-center border border-base-200">
          <p className="text-base-content/50 italic">No categories found.</p>
        </div>
      ) : (
        <div className="overflow-x-auto bg-base-100 rounded-2xl shadow-md border border-base-200">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Slug</th>
                <th>Description</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => (
                <tr key={c.id}>
                  <td className="font-bold">{c.name}</td>
                  <td className="opacity-70">{c.slug}</td>
                  <td className="max-w-md">{c.description || "—"}</td>
                  <td>
                    <span className={`badge badge-sm ${c.is_active ? "badge-success text-white" : "badge-ghost"}`}>
                      {c.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default ManageCategories;
