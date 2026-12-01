import React, { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { FaBell, FaCheckDouble, FaTrash } from "react-icons/fa";
import useAxiosSecure from "../../Hooks/useAxiosSecure";
import useAuth from "../../Hooks/useAuth";

const NotificationBell = () => {
  const { user } = useAuth();
  const axiosSecure = useAxiosSecure();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const { data } = useQuery({
    queryKey: ["notifications", user?.id],
    enabled: !!user,
    refetchInterval: 15000,
    queryFn: async () => {
      const res = await axiosSecure.get("/notifications");
      return res.data;
    },
  });

  const notifications = data?.notifications || [];
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const markReadMutation = useMutation({
    mutationFn: async (id) => {
      const res = await axiosSecure.patch(`/notifications/${id}/read`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      const res = await axiosSecure.patch("/notifications/read-all");
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const res = await axiosSecure.delete(`/notifications/${id}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  if (!user) return null;

  const getNotificationTarget = (notification) => {
    const role = user?.role;
    const hasReport = Boolean(notification.report_id);

    if (role === "admin") {
      if (notification.type === "new_report" || !hasReport) {
        return "/dashboard/admin/all-issues";
      }
      return `/issue-details/${notification.report_id}`;
    }

    if (role === "worker") {
      if (notification.type === "assignment" || !hasReport) {
        return "/dashboard/worker/assigned-issues";
      }
      return `/issue-details/${notification.report_id}`;
    }

    if (hasReport) {
      return `/issue-details/${notification.report_id}`;
    }
    return "/dashboard/citizen/my-issues";
  };

  const handleOpenNotification = (notification) => {
    if (!notification.is_read) {
      markReadMutation.mutate(notification.id);
    }
    setOpen(false);
    navigate(getNotificationTarget(notification));
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="btn btn-ghost btn-circle btn-sm relative"
        aria-label="Notifications"
      >
        <FaBell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="badge badge-error badge-xs text-white absolute -top-1 -right-1 px-1.5">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-base-100 shadow-xl rounded-xl border border-base-200 z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-base-200 bg-base-200/50">
            <span className="font-bold text-sm">
              Notifications {unreadCount > 0 ? `(${unreadCount} unread)` : ""}
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllReadMutation.mutate()}
                disabled={markAllReadMutation.isPending}
                className="btn btn-ghost btn-xs gap-1 text-primary"
              >
                <FaCheckDouble /> Mark all read
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-base-200">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-sm text-base-content/50 italic">
                No notifications yet.
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => handleOpenNotification(n)}
                  className={`p-3 flex items-start gap-3 cursor-pointer hover:bg-base-200/60 transition-colors ${
                    !n.is_read ? "bg-primary/5" : ""
                  }`}
                >
                  <div
                    className={`w-2 h-2 rounded-full mt-2 shrink-0 ${
                      !n.is_read ? "bg-primary" : "bg-transparent"
                    }`}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-base-content line-clamp-1">
                      {n.title}
                    </p>
                    <p className="text-xs text-base-content/70 line-clamp-2 mt-0.5">
                      {n.message}
                    </p>
                    <p className="text-[11px] text-base-content/40 mt-1">
                      {new Date(n.created_at).toLocaleString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteMutation.mutate(n.id);
                    }}
                    className="btn btn-ghost btn-xs text-base-content/40 hover:text-error shrink-0"
                    title="Delete notification"
                  >
                    <FaTrash />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
