import React, { useContext } from "react";
import { Navigate, useLocation } from "react-router";
import { AuthContext } from "../Authentication/Context/AuthContext";
import Loading from "../Pages/Loading/Loading";
import { dashboardPath } from "../Utils/constants";

const PrivateRoute = ({ children, allowedRoles }) => {
  const { user, loading } = useContext(AuthContext);
  const location = useLocation();

  if (loading) {
    return <Loading />;
  }

  if (!user) {
    return <Navigate state={{ from: location }} to="/login"></Navigate>;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={dashboardPath[user.role] || "/dashboard/citizen"} replace />;
  }

  return children;
};

export default PrivateRoute;
