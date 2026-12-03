import React from "react";
import { NavLink, Outlet } from "react-router";
import { FaHome, FaUsers, FaUserShield, FaClipboardList, FaBars } from "react-icons/fa";
import useAuth from "../../../Hooks/useAuth";

const AdminDashboard = () => {
  const { user } = useAuth();

  return (
    <div className="drawer lg:drawer-open">
      <input id="my-drawer-2" type="checkbox" className="drawer-toggle" />
      <div className="drawer-content flex flex-col p-4">
        {/* Page content here */}
        <label
          htmlFor="my-drawer-2"
          className="btn btn-primary text-white drawer-button lg:hidden mb-4 w-fit"
        >
          <FaBars /> Open Menu
        </label>
        <Outlet />
      </div>
      <div className="drawer-side z-40">
        <label htmlFor="my-drawer-2" aria-label="close sidebar" className="drawer-overlay"></label>
        <ul className="menu p-4 w-80 min-h-full bg-base-200 text-base-content flex flex-col">
          {/* Sidebar content here */}
          <div className="mb-6 flex flex-col items-center">
            <div className="avatar placeholder mb-2">
              <div className="bg-primary text-white rounded-full w-16 h-16 flex items-center justify-center">
                <span className="text-xl font-bold leading-none">
                  {(user?.name || "A").charAt(0).toUpperCase()}
                </span>
              </div>
            </div>
            <h2 className="text-xl font-bold">
              {user?.is_chief_admin ? "Chief Admin" : "Admin Dashboard"}
            </h2>
            <p className="text-sm opacity-70">Welcome, {user?.name}</p>
          </div>

          <li>
            <NavLink to="/dashboard/admin" end>
              <FaHome /> Overview
            </NavLink>
          </li>
          <li>
            <NavLink to="/dashboard/admin/manage-staff">
              <FaUserShield /> Manage Staff
            </NavLink>
          </li>
          <li>
            <NavLink to="/dashboard/admin/users">
              <FaUsers /> Users
            </NavLink>
          </li>
          <li>
            <NavLink to="/dashboard/admin/categories">
              <FaClipboardList /> Categories
            </NavLink>
          </li>
          <li>
            <NavLink to="/dashboard/admin/all-issues">
              <FaClipboardList /> All Issues
            </NavLink>
          </li>
        </ul>
      </div>
    </div>
  );
};

export default AdminDashboard;
