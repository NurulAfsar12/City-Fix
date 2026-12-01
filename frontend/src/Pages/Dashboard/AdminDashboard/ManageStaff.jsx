import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import Swal from "sweetalert2";
import useAxiosSecure from "../../../Hooks/useAxiosSecure";
import { DHAKA_LOCATIONS } from "../../../data/dhakaLocations";

const emptyForm = {
  name: "",
  email: "",
  phone: "",
  password: "",
  categories: [],
  thanas: [], // { city_corporation, thana }
};

const ManageStaff = () => {
  const axiosSecure = useAxiosSecure();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(emptyForm);

  const { data, isLoading } = useQuery({
    queryKey: ["workers"],
    queryFn: async () => {
      const res = await axiosSecure.get("/workers");
      return res.data;
    },
  });

  const { data: categoriesData } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const res = await axiosSecure.get("/categories");
      return res.data;
    },
  });

  const [corpFilter, setCorpFilter] = useState("dncc");

  const createWorkerMutation = useMutation({
    mutationFn: async () => {
      const res = await axiosSecure.post("/workers", form);
      return res.data;
    },
    onSuccess: () => {
      setForm(emptyForm);
      queryClient.invalidateQueries({ queryKey: ["workers"] });
      Swal.fire({
        position: "top-end",
        icon: "success",
        title: "Worker created successfully!",
        showConfirmButton: false,
        timer: 1500,
      });
    },
    onError: (error) => {
      Swal.fire({
        icon: "error",
        title: "Worker creation failed",
        text: error.response?.data?.message || "Something went wrong!",
      });
    },
  });

  const categories = categoriesData?.categories || [];
  const workers = data?.workers || [];
  const corpThanas = useMemo(
    () => DHAKA_LOCATIONS.find((c) => c.id === corpFilter)?.thanas || [],
    [corpFilter]
  );

  const toggleCategory = (id) => {
    setForm((current) => ({
      ...current,
      categories: current.categories.includes(id)
        ? current.categories.filter((categoryId) => categoryId !== id)
        : [...current.categories, id],
    }));
  };

  const toggleThana = (cityCorporation, thana) => {
    setForm((current) => {
      const exists = current.thanas.some(
        (t) => t.city_corporation === cityCorporation && t.thana === thana
      );
      return {
        ...current,
        thanas: exists
          ? current.thanas.filter(
              (t) => !(t.city_corporation === cityCorporation && t.thana === thana)
            )
          : [...current.thanas, { city_corporation: cityCorporation, thana }],
      };
    });
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    createWorkerMutation.mutate();
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <span className="loading loading-spinner loading-lg text-primary"></span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-extrabold">Manage Staff</h2>

      <form
        onSubmit={handleSubmit}
        className="bg-base-100 rounded-2xl shadow-md border border-base-200 p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold">Create Worker</h3>
          <span className="text-xs text-base-content/50">
            Password must be at least 8 characters
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="form-control">
            <span className="label-text mb-1">Name</span>
            <input
              required
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              className="input input-bordered w-full"
              placeholder="Worker name"
            />
          </label>

          <label className="form-control">
            <span className="label-text mb-1">Email</span>
            <input
              required
              type="email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              className="input input-bordered w-full"
              placeholder="worker@example.com"
            />
          </label>

          <label className="form-control">
            <span className="label-text mb-1">Phone (optional)</span>
            <input
              type="tel"
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
              className="input input-bordered w-full"
              placeholder="01XXXXXXXXX"
            />
          </label>

          <label className="form-control">
            <span className="label-text mb-1">Password</span>
            <input
              required
              type="password"
              minLength={8}
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              className="input input-bordered w-full"
              placeholder="At least 8 characters"
            />
          </label>
        </div>

        <div>
          <span className="label-text mb-2 block">Categories</span>
          <div className="flex flex-wrap gap-2">
            {categories.map((category) => (
              <label
                key={category.id}
                className="badge badge-outline gap-2 py-3 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={form.categories.includes(category.id)}
                  onChange={() => toggleCategory(category.id)}
                />
                {category.name}
              </label>
            ))}
          </div>
          <p className="text-xs text-base-content/50 mt-2">
            Leave empty for a general fallback worker. Category workers are preferred for auto-assignment.
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="label-text">Assigned Thanas / Areas</span>
            <div className="flex gap-1">
              {DHAKA_LOCATIONS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`btn btn-xs ${corpFilter === c.id ? "btn-primary text-white" : "btn-ghost"}`}
                  onClick={() => setCorpFilter(c.id)}
                >
                  {c.id.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 max-h-48 overflow-auto p-2 border border-base-200 rounded-lg">
            {corpThanas.map((t) => {
              const corpName = DHAKA_LOCATIONS.find((c) => c.id === corpFilter)?.name;
              const checked = form.thanas.some(
                (x) => x.city_corporation === corpName && x.thana === t.name
              );
              return (
                <label key={t.name} className="badge badge-outline gap-2 py-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleThana(corpName, t.name)}
                  />
                  {t.name}
                </label>
              );
            })}
          </div>
          <p className="text-xs text-base-content/50 mt-2">
            Assign worker to thana(s). For each thana, assign at least one category so reports are routed to the right worker.
          </p>
        </div>

        <button
          type="submit"
          disabled={createWorkerMutation.isPending}
          className="btn btn-primary text-white"
        >
          {createWorkerMutation.isPending ? "Creating..." : "Create Worker"}
        </button>
      </form>

      {workers.length === 0 ? (
        <div className="bg-base-100 rounded-2xl p-12 text-center border border-base-200">
          <p className="text-base-content/50 italic">No staff members yet.</p>
        </div>
      ) : (
        <div className="overflow-x-auto bg-base-100 rounded-2xl shadow-md border border-base-200">
          <table className="table">
            <thead>
              <tr>
                <th>Staff Member</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Categories</th>
                <th>Thanas</th>
                <th>Role</th>
              </tr>
            </thead>
            <tbody>
              {workers.map((worker) => (
                <tr key={worker.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <div className="avatar placeholder">
                        <div className="bg-secondary text-secondary-content rounded-full w-10">
                          <span className="font-bold">
                            {(worker.name || "W").charAt(0).toUpperCase()}
                          </span>
                        </div>
                      </div>
                      <Link to={`/dashboard/admin/users/${worker.id}`} className="font-bold link link-primary">{worker.name}</Link>
                    </div>
                  </td>
                  <td>{worker.email}</td>
                  <td>{worker.phone || "—"}</td>
                  <td>
                    {(worker.categories || []).length ? (
                      <div className="flex flex-wrap gap-1">
                        {worker.categories.map((category) => (
                          <span
                            key={category.id}
                            className="badge badge-neutral badge-outline badge-sm"
                          >
                            {category.name}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="badge badge-ghost badge-sm">
                        No categories
                      </span>
                    )}
                  </td>
                  <td>
                    {(worker.thanas || []).length ? (
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {worker.thanas.slice(0, 4).map((t, i) => (
                          <span key={i} className="badge badge-neutral badge-outline badge-sm">
                            {t.thana}
                          </span>
                        ))}
                        {worker.thanas.length > 4 && (
                          <span className="badge badge-ghost badge-sm">+{worker.thanas.length - 4}</span>
                        )}
                      </div>
                    ) : (
                      <span className="badge badge-ghost badge-sm">No thanas</span>
                    )}
                  </td>
                  <td>
                    <span className="badge badge-info badge-sm uppercase font-semibold text-white">
                      Worker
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

export default ManageStaff;
