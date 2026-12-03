import React, { useContext, useEffect, useState } from "react";
import Swal from "sweetalert2";
import { AuthContext } from "../../../Authentication/Context/AuthContext";
import useAxiosSecure from "../../../Hooks/useAxiosSecure";
import { APP_URL } from "../../../Utils/constants";
import {
  FaEnvelope,
  FaPhone,
  FaShieldAlt,
  FaCalendarAlt,
  FaEdit,
  FaCamera,
  FaSave,
  FaTimes,
} from "react-icons/fa";

const roleBadge = {
  admin: "badge-error",
  worker: "badge-info",
  citizen: "badge-success",
};

const UserProfile = () => {
  const { user, updateUser } = useContext(AuthContext);
  const axiosSecure = useAxiosSecure();
  const isCitizen = user?.role === "citizen";

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(user?.name || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [secondaryPhone, setSecondaryPhone] = useState(user?.secondary_phone || "");
  const [imageFile, setImageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  useEffect(() => {
    setName(user?.name || "");
    setPhone(user?.phone || "");
    setSecondaryPhone(user?.secondary_phone || "");
  }, [user]);

  useEffect(() => {
    if (!imageFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const avatarSrc =
    previewUrl || (user?.profile_image ? `${APP_URL}${user.profile_image}` : null);

  const handleCancel = () => {
    setName(user?.name || "");
    setPhone(user?.phone || "");
    setSecondaryPhone(user?.secondary_phone || "");
    setImageFile(null);
    setEditing(false);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      Swal.fire({ icon: "warning", title: "Name is required" });
      return;
    }

    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("name", name.trim());
      formData.append("phone", phone.trim());
      formData.append("secondary_phone", secondaryPhone.trim());
      if (imageFile) {
        formData.append("profile_image", imageFile);
      }

      const res = await axiosSecure.patch("/user/profile", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      if (res.data?.success && res.data?.user) {
        updateUser?.(res.data.user);
        setImageFile(null);
        setEditing(false);
        Swal.fire({
          position: "top-end",
          icon: "success",
          title: "Profile updated!",
          showConfirmButton: false,
          timer: 1500,
        });
      }
    } catch (error) {
      Swal.fire({
        icon: "error",
        title: "Update Failed",
        text: error.response?.data?.message || "Could not update profile.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="bg-base-100 rounded-2xl shadow-md border border-base-200 p-8">
        <div className="flex justify-end mb-2">
          {isCitizen && !editing && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="btn btn-sm btn-outline btn-primary gap-1"
            >
              <FaEdit /> Edit Profile
            </button>
          )}
        </div>

        <div className="flex flex-col items-center text-center mb-8">
          <div className="relative mb-4">
            <div className="avatar placeholder">
              <div className="bg-primary text-primary-content rounded-full w-24 h-24 overflow-hidden flex items-center justify-center">
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={user?.name || "Profile"}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-4xl font-bold leading-none">
                    {(user?.name || "U").charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
            </div>

            {editing && (
              <label
                className="btn btn-circle btn-xs btn-primary text-white absolute bottom-0 right-0 cursor-pointer shadow"
                title="Change profile picture"
              >
                <FaCamera />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                />
              </label>
            )}
          </div>

          <h2 className="text-2xl font-extrabold">{user?.name}</h2>
          <span
            className={`badge ${roleBadge[user?.role] || "badge-neutral"} badge-sm uppercase font-semibold text-white mt-2`}
          >
            {user?.role}
          </span>
        </div>

        {editing ? (
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-base-content/60 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="input input-bordered w-full"
                placeholder="Your full name"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-base-content/60 mb-1">
                Primary Phone Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="input input-bordered w-full"
                placeholder="01XXXXXXXXX"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-base-content/60 mb-1">
                Second Phone Number
              </label>
              <input
                type="tel"
                value={secondaryPhone}
                onChange={(e) => setSecondaryPhone(e.target.value)}
                className="input input-bordered w-full"
                placeholder="Optional second phone number"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleCancel}
                disabled={saving}
                className="btn btn-ghost btn-sm gap-1"
              >
                <FaTimes /> Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="btn btn-primary btn-sm text-white gap-1"
              >
                <FaSave /> {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        ) : (
          <ul className="space-y-4">
            <li className="flex items-center gap-3 bg-base-200 rounded-xl px-4 py-3">
              <FaEnvelope className="text-primary" />
              <div>
                <p className="text-xs text-base-content/50">Email</p>
                <p className="font-medium">{user?.email}</p>
              </div>
            </li>
            <li className="flex items-center gap-3 bg-base-200 rounded-xl px-4 py-3">
              <FaPhone className="text-primary" />
              <div>
                <p className="text-xs text-base-content/50">Phone</p>
                <p className="font-medium">{user?.phone || "Not provided"}</p>
              </div>
            </li>
            <li className="flex items-center gap-3 bg-base-200 rounded-xl px-4 py-3">
              <FaPhone className="text-primary" />
              <div>
                <p className="text-xs text-base-content/50">Second Phone Number</p>
                <p className="font-medium">{user?.secondary_phone || "Not provided"}</p>
              </div>
            </li>
            <li className="flex items-center gap-3 bg-base-200 rounded-xl px-4 py-3">
              <FaShieldAlt className="text-primary" />
              <div>
                <p className="text-xs text-base-content/50">Account Type</p>
                <p className="font-medium capitalize">{user?.role} Account</p>
              </div>
            </li>
            {user?.created_at && (
              <li className="flex items-center gap-3 bg-base-200 rounded-xl px-4 py-3">
                <FaCalendarAlt className="text-primary" />
                <div>
                  <p className="text-xs text-base-content/50">Member Since</p>
                  <p className="font-medium">
                    {new Date(user.created_at).toLocaleDateString()}
                  </p>
                </div>
              </li>
            )}
          </ul>
        )}
      </div>
    </div>
  );
};

export default UserProfile;
