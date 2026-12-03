import React, { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import Swal from "sweetalert2";
import useAxiosSecure from "../../../Hooks/useAxiosSecure";
import {
  FaUserPlus,
  FaTrash,
  FaSearch,
} from "react-icons/fa";

const statusBadge = (status) => {
  switch (status) {
    case "resolved":
      return "badge-success";
    case "pending":
      return "badge-warning";
    case "rejected":
      return "badge-error";
    case "in_progress":
      return "badge-info";
    default:
      return "badge-neutral";
  }
};

const formatCountdown = (autoAssignAt, nowMs) => {
  if (!autoAssignAt) return null;
  const targetMs = new Date(autoAssignAt).getTime();
  if (Number.isNaN(targetMs)) return null;

  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const exactTime = new Date(targetMs).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  if (diffSec <= 0) {
    return { label: "Auto-assigning soon...", exactTime };
  }

  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  return { label: `Auto-assigns in ${mm}:${ss}`, exactTime };
};

const AdminAllIssues = () => {
  const axiosSecure = useAxiosSecure();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [assignModal, setAssignModal] = useState(null);
  const [selectedWorker, setSelectedWorker] = useState("");
  const [notes, setNotes] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const status = searchParams.get("status");
    const priority = searchParams.get("priority");
    setStatusFilter(status || "all");
    setPriorityFilter(priority || "all");
  }, [searchParams]);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["admin-all-issues"],
    refetchInterval: 15000,
    queryFn: async () => {
      const res = await axiosSecure.get("/reports");
      return res.data;
    },
  });

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const { data: workersData } = useQuery({
    queryKey: ["workers"],
    enabled: !!assignModal,
    queryFn: async () => {
      const res = await axiosSecure.get("/workers");
      return res.data;
    },
  });

  const workers = workersData?.workers || [];

  const isWorkerEligible = (worker, report) => {
    if (!report) return false;
    const categoryMatch =
      !report.category?.id ||
      (worker.categories || []).some((category) => category.id === report.category.id);

    let locationMatch = true;
    if (report.city_corporation && report.thana) {
      locationMatch = (worker.thanas || []).some(
        (t) =>
          t.city_corporation?.toLowerCase() === report.city_corporation.toLowerCase() &&
          t.thana?.toLowerCase() === report.thana.toLowerCase()
      );
    } else if (report.area?.id) {
      locationMatch = (worker.areas || []).some((a) => a.id === report.area.id);
    }

    return categoryMatch && locationMatch;
  };

  const eligibleWorkers = assignModal
    ? workers.filter((worker) => isWorkerEligible(worker, assignModal))
    : [];
  const otherWorkers = assignModal
    ? workers.filter((worker) => !isWorkerEligible(worker, assignModal))
    : [];
  const selectedWorkerObj = workers.find((w) => String(w.id) === String(selectedWorker));
  const isForceAssign =
    Boolean(assignModal && selectedWorkerObj && !isWorkerEligible(selectedWorkerObj, assignModal));

  // Assign a report to a worker
  const assignMutation = useMutation({
    mutationFn: async ({ reportId }) => {
      const res = await axiosSecure.post("/assignments", {
        report_id: reportId,
        worker_id: Number(selectedWorker),
        notes: notes || null,
      });
      return res.data;
    },
    onSuccess: () => {
      setAssignModal(null);
      setSelectedWorker("");
      setNotes("");
      refetch();
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      Swal.fire({
        position: "top-end",
        icon: "success",
        title: "Report assigned successfully!",
        showConfirmButton: false,
        timer: 1500,
      });
    },
    onError: (error) => {
      Swal.fire({
        icon: "error",
        title: "Assignment Failed",
        text: error.response?.data?.message || "Something went wrong!",
      });
    },
  });

  // Change report status
  const statusMutation = useMutation({
    mutationFn: async ({ id, status }) => {
      const res = await axiosSecure.patch(`/reports/${id}/status`, { status });
      return res.data;
    },
    onSuccess: (res) => {
      refetch();
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      Swal.fire({
        position: "top-end",
        icon: "success",
        title: res.message || "Status updated!",
        showConfirmButton: false,
        timer: 1500,
      });
    },
    onError: (error) => {
      Swal.fire({
        icon: "error",
        title: "Update Failed",
        text: error.response?.data?.message || "Something went wrong!",
      });
    },
  });

  // Delete a report
  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const res = await axiosSecure.delete(`/reports/${id}`);
      return res.data;
    },
    onSuccess: () => {
      refetch();
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      Swal.fire("Deleted!", "The issue has been deleted.", "success");
    },
    onError: (error) => {
      Swal.fire(
        "Error!",
        error.response?.data?.message || "Something went wrong.",
        "error"
      );
    },
  });

  const handleDelete = (report) => {
    Swal.fire({
      title: "Are you sure?",
      text: `You are about to delete "${report.title}"!`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      cancelButtonColor: "#3085d6",
      confirmButtonText: "Yes, delete it!",
    }).then((result) => {
      if (result.isConfirmed) {
        deleteMutation.mutate(report.id);
      }
    });
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <span className="loading loading-spinner loading-lg text-primary"></span>
      </div>
    );
  }

  const reports = data?.reports || [];

  const filteredReports = reports.filter((r) => {
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      r.title?.toLowerCase().includes(q) ||
      r.location?.toLowerCase().includes(q) ||
      r.category?.name?.toLowerCase().includes(q) ||
      r.user?.name?.toLowerCase().includes(q);

    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "pending" && ["pending", "in_review"].includes(r.status)) ||
      (statusFilter === "in_progress" && ["assigned", "in_progress"].includes(r.status)) ||
      r.status === statusFilter;

    const matchesPriority = priorityFilter === "all" || r.priority === priorityFilter;
    return matchesSearch && matchesStatus && matchesPriority;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <h2 className="text-2xl font-extrabold">All Issues</h2>
        <div className="flex flex-col md:flex-row gap-2 w-full md:w-auto">
          <div className="relative w-full md:w-64">
            <input
              type="text"
              placeholder="Search issues..."
              className="input input-bordered w-full pl-10"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <FaSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
          </div>
          <select className="select select-bordered" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All Status</option>
            <option value="pending">Pending</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
            <option value="rejected">Rejected</option>
          </select>
          <select className="select select-bordered" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
            <option value="all">All Priority</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
        </div>
      </div>

      {filteredReports.length === 0 ? (
        <div className="bg-base-100 rounded-2xl p-12 text-center border border-base-200">
          <p className="text-base-content/50 italic">No issues found.</p>
        </div>
      ) : (
        <div className="overflow-x-auto bg-base-100 rounded-2xl shadow-md border border-base-200">
          <table className="table">
            <thead>
              <tr>
                <th>Issue</th>
                <th>Reporter</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Assigned To</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredReports.map((report) => (
                <tr key={report.id}>
                  <td>
                    <div>
                      <Link
                        to={`/issue-details/${report.id}`}
                        className="font-bold link link-primary line-clamp-1"
                      >
                        {report.title}
                      </Link>
                      <div className="text-sm opacity-50 line-clamp-1">
                        {report.category?.name} — {report.location}
                      </div>
                    </div>
                  </td>
                  <td>
                    {report.user?.id ? (
                      <Link to={`/dashboard/admin/users/${report.user.id}`} className="link link-primary">{report.user.name}</Link>
                    ) : report.user?.name}
                  </td>
                  <td className="capitalize">{report.priority}</td>
                  <td>
                    <div className="space-y-1">
                      <select
                        className={`select select-xs w-full uppercase font-semibold text-white border-none ${statusBadge(report.status)}`}
                        value={report.status}
                        onChange={(e) =>
                          statusMutation.mutate({
                            id: report.id,
                            status: e.target.value,
                          })
                        }
                      >
                        <option value="pending">Pending</option>
                        <option value="in_review">In Review</option>
                        <option value="assigned">Assigned</option>
                        <option value="in_progress">In Progress</option>
                        <option value="resolved">Resolved</option>
                        <option value="rejected">Rejected</option>
                      </select>
                      {report.status === "pending" && report.auto_assign_at && (() => {
                        const countdown = formatCountdown(report.auto_assign_at, nowMs);
                        return countdown ? (
                          <div className="text-[11px] font-medium text-warning leading-tight">
                            <div>{countdown.label}</div>
                            <div className="opacity-70">at {countdown.exactTime}</div>
                          </div>
                        ) : null;
                      })()}
                    </div>
                  </td>
                  <td>
                  {report.assignment?.worker ? (
                    <div>
                      <Link to={`/dashboard/admin/users/${report.assignment.worker.id}`} className="font-semibold text-sm link link-primary">
                        {report.assignment.worker.name}
                      </Link>
                      <div className="text-xs opacity-50">
                        {report.assignment.status.replace("_", " ")}
                      </div>
                    </div>
                  ) : (
                    <span className="badge badge-ghost badge-sm">Not assigned</span>
                  )}
                </td>
                  <td>
                    <div className="flex gap-1">
                      {!["resolved", "rejected"].includes(report.status) && (
                        <button
                          onClick={() => {
                            setAssignModal(report);
                            setSelectedWorker(
                              report.assignment?.worker?.id
                                ? String(report.assignment.worker.id)
                                : ""
                            );
                          }}
                          className="btn btn-primary btn-xs text-white gap-1"
                          title={
                            report.assignment?.worker
                              ? "Reassign to another worker"
                              : "Assign to worker"
                          }
                        >
                          <FaUserPlus />
                          {report.assignment?.worker ? "Reassign" : "Assign"}
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(report)}
                        className="btn btn-error btn-xs text-white gap-1"
                      >
                        <FaTrash />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Assign Modal */}
      {assignModal && (
        <div className="modal modal-open">
          <div className="modal-box">
            <h3 className="font-bold text-lg mb-1">
              {assignModal.assignment?.worker ? "Reassign Worker" : "Assign to Worker"}
            </h3>
            <p className="text-sm text-base-content/60 mb-2 line-clamp-1">
              {assignModal.title}
            </p>
            <div className="flex flex-wrap gap-1.5 mb-4">
              {assignModal.category?.name && (
                <span className="badge badge-outline badge-sm">{assignModal.category.name}</span>
              )}
              {(assignModal.thana || assignModal.city_corporation) && (
                <span className="badge badge-outline badge-sm">
                  {[assignModal.thana, assignModal.city_corporation].filter(Boolean).join(", ")}
                </span>
              )}
              <span
                className={`badge badge-sm text-white ${
                  eligibleWorkers.length > 0 ? "badge-success" : "badge-warning"
                }`}
              >
                {eligibleWorkers.length} Eligible
              </span>
            </div>

            {eligibleWorkers.length > 0 && (
              <div className="mb-3 p-2.5 rounded-xl bg-success/10 border border-success/20">
                <p className="text-xs font-semibold text-success mb-1.5">
                  Eligible Worker(s) for this Thana &amp; Category:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {eligibleWorkers.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setSelectedWorker(String(w.id))}
                      className={`btn btn-xs ${
                        String(selectedWorker) === String(w.id)
                          ? "btn-success text-white"
                          : "btn-outline btn-success"
                      }`}
                    >
                      {w.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-base-content/70 mb-1">
                  Select Staff Member (Eligible or Force Assign)
                </label>
                <select
                  className="select select-bordered w-full"
                  value={selectedWorker}
                  onChange={(e) => setSelectedWorker(e.target.value)}
                >
                  <option value="" disabled>
                    Choose a worker
                  </option>
                  {eligibleWorkers.length > 0 && (
                    <optgroup label="Eligible Workers (Matches Thana/Area & Category)">
                      {eligibleWorkers.map((worker) => (
                        <option key={worker.id} value={worker.id}>
                          {worker.name} ({worker.email})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {otherWorkers.length > 0 && (
                    <optgroup label="Other Workers (Force Assign)">
                      {otherWorkers.map((worker) => (
                        <option key={worker.id} value={worker.id}>
                          {worker.name} ({worker.email})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                {isForceAssign ? (
                  <p className="text-xs text-warning mt-1 font-medium">
                    Force assigning outside this report&apos;s thana/area or category.
                  </p>
                ) : (
                  <p className="text-xs text-base-content/50 mt-1">
                    {eligibleWorkers.length > 0
                      ? "Click an eligible worker above or choose any worker to force assign."
                      : "No worker matches this thana & category; select any worker to force assign."}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-base-content/70 mb-1">
                  Notes (optional)
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Add any instructions for the worker..."
                  className="textarea textarea-bordered w-full"
                />
              </div>
            </div>

            <div className="modal-action">
              <button
                className="btn btn-ghost"
                onClick={() => {
                  setAssignModal(null);
                  setSelectedWorker("");
                  setNotes("");
                }}
              >
                Cancel
              </button>
              <button
                className="btn btn-primary text-white"
                disabled={!selectedWorker || assignMutation.isPending}
                onClick={() =>
                  assignMutation.mutate({ reportId: assignModal.id })
                }
              >
                Confirm Assignment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminAllIssues;
