import React, { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import Swal from "sweetalert2";
import useAxiosSecure from "../../../Hooks/useAxiosSecure";
import { FaUpload, FaTimes } from "react-icons/fa";
import { DHAKA_LOCATIONS } from "../../../data/dhakaLocations";

const ReportIssue = () => {
  const { register, handleSubmit, reset, setValue, watch } = useForm();
  const [loading, setLoading] = useState(false);
  const axiosSecure = useAxiosSecure();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const selectedCityCorporation = watch("city_corporation");
  const selectedThana = watch("thana");
  const selectedWard = watch("ward");
  const selectedImage = watch("image");
  const imageFile = selectedImage?.[0] || null;
  const [previewUrl, setPreviewUrl] = useState(null);

  useEffect(() => {
    if (!imageFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  // Fetch categories for the dropdown
  const { data: categoriesData } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const res = await axiosSecure.get("/categories");
      return res.data;
    },
  });

  const { data: areasData } = useQuery({
    queryKey: ["areas"],
    queryFn: async () => {
      const res = await axiosSecure.get("/areas");
      return res.data;
    },
  });

  const categories = categoriesData?.categories || [];

  const selectedCorp = useMemo(
    () => DHAKA_LOCATIONS.find((c) => c.id === selectedCityCorporation),
    [selectedCityCorporation]
  );
  const thanas = selectedCorp?.thanas || [];
  const selectedThanaObj = useMemo(
    () => thanas.find((t) => t.name === selectedThana),
    [thanas, selectedThana]
  );
  const wards = selectedThanaObj?.wards || [];

  const onSubmit = async (data) => {
    if (!data.image?.[0]) {
      Swal.fire({
        icon: "warning",
        title: "Photo Required",
        text: "Please upload a photo of the issue before submitting.",
      });
      return;
    }

    setLoading(true);

    try {
      const corp = DHAKA_LOCATIONS.find((c) => c.id === data.city_corporation);
      const locationStr = [corp?.name, data.thana, data.ward ? `Ward ${data.ward}` : null, data.address]
        .filter(Boolean)
        .join(", ");

      const formData = new FormData();
      formData.append("category_id", data.category_id);
      formData.append("city_corporation", corp?.name || data.city_corporation);
      formData.append("thana", data.thana);
      formData.append("ward", data.ward);
      formData.append("title", data.title);
      formData.append("description", data.description);
      formData.append("location", locationStr);
      formData.append("priority", data.priority);

      if (data.image?.[0]) {
        formData.append("image", data.image[0]);
      }

      const res = await axiosSecure.post("/reports", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      if (res.data.success) {
        queryClient.invalidateQueries({ queryKey: ["notifications"] });
        queryClient.invalidateQueries({ queryKey: ["my-issues"] });
        queryClient.invalidateQueries({ queryKey: ["citizen-dashboard"] });
        const assigned = res.data.report?.assignment?.worker;
        Swal.fire({
          position: "top-end",
          icon: "success",
          title: "Issue Reported Successfully!",
          text: assigned
            ? `Your issue has been assigned to ${assigned.name}.`
            : "Your issue has been submitted and is pending review.",
          showConfirmButton: false,
          timer: 2000,
        });
        reset();
        navigate("/dashboard/citizen/my-issues");
      }
    } catch (error) {
      console.error(error);
      Swal.fire({
        icon: "error",
        title: "Submission Failed",
        text:
          error.response?.data?.message ||
          "Something went wrong. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto">
      <div className="bg-base-100 rounded-2xl shadow-md border border-base-200 p-8">
        <h2 className="text-2xl font-extrabold mb-1">Report an Issue</h2>
        <p className="text-base-content/60 mb-8">
          Spotted a problem in your city? Let us know and we'll get it fixed.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          {/* Title */}
          <div>
            <label className="block text-sm font-medium text-base-content/70 mb-1">
              Issue Title
            </label>
            <input
              {...register("title", { required: true })}
              placeholder="e.g. Broken streetlight on Main Street"
              className="input input-bordered w-full"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Category */}
            <div>
              <label className="block text-sm font-medium text-base-content/70 mb-1">
                Category
              </label>
              <select
                {...register("category_id", { required: true })}
                className="select select-bordered w-full"
                defaultValue=""
              >
                <option value="" disabled>
                  Select a category
                </option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Priority */}
            <div>
              <label className="block text-sm font-medium text-base-content/70 mb-1">
                Priority
              </label>
              <select
                {...register("priority")}
                className="select select-bordered w-full"
                defaultValue="normal"
              >
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>

          {/* Location - 3 level hierarchy */}
          <div className="border border-base-200 rounded-xl p-4 space-y-4">
            <h3 className="text-sm font-semibold text-base-content/80">Location</h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-base-content/60 mb-1">
                  1. City Corporation
                </label>
                <select
                  {...register("city_corporation", { required: true })}
                  className="select select-bordered w-full select-sm"
                  defaultValue=""
                  onChange={(e) => {
                    setValue("city_corporation", e.target.value, { shouldValidate: true });
                    setValue("thana", "");
                    setValue("ward", "");
                  }}
                >
                  <option value="" disabled>Select city corporation</option>
                  {DHAKA_LOCATIONS.map((corp) => (
                    <option key={corp.id} value={corp.id}>{corp.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-base-content/60 mb-1">
                  2. Thana / Area
                </label>
                <select
                  {...register("thana", { required: true })}
                  className="select select-bordered w-full select-sm"
                  defaultValue=""
                  disabled={!selectedCityCorporation}
                  onChange={(e) => {
                    setValue("thana", e.target.value, { shouldValidate: true });
                    setValue("ward", "");
                  }}
                >
                  <option value="" disabled>Select thana / area</option>
                  {thanas.map((t) => (
                    <option key={t.name} value={t.name}>{t.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-base-content/60 mb-1">
                  3. Ward Number
                </label>
                <select
                  {...register("ward", { required: true })}
                  className="select select-bordered w-full select-sm"
                  defaultValue=""
                  disabled={!selectedThana}
                >
                  <option value="" disabled>Select ward</option>
                  {wards.map((w) => (
                    <option key={w} value={w}>Ward {w}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-base-content/60 mb-1">
                Address / Landmark
              </label>
              <input
                {...register("address", { required: true })}
                placeholder="e.g. House 12, Road 5, near market"
                className="input input-bordered w-full input-sm"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-base-content/70 mb-1">
              Description
            </label>
            <textarea
              {...register("description", { required: true })}
              rows={4}
              placeholder="Describe the issue in detail..."
              className="textarea textarea-bordered w-full"
            />
          </div>

          {/* Image Upload */}
          <div>
            <label className="block text-sm font-medium text-base-content/70 mb-1">
              Photo
            </label>
            <label className="flex items-center gap-3 border-2 border-dashed border-base-300 rounded-xl px-4 py-6 cursor-pointer hover:border-primary transition-colors">
              <FaUpload className="text-primary shrink-0" />
              <span className="text-base-content/60 text-sm truncate">
                {imageFile
                  ? `${imageFile.name} (${(imageFile.size / 1024 / 1024).toFixed(2)} MB)`
                  : "Click to upload a photo of the issue (jpg, png — max 5MB)"}
              </span>
              <input
                {...register("image")}
                type="file"
                accept="image/*"
                className="hidden"
              />
            </label>

            {previewUrl && (
              <div className="mt-3 relative inline-block">
                <img
                  src={previewUrl}
                  alt="Selected issue preview"
                  className="max-h-48 rounded-xl border border-base-300 object-cover shadow-sm"
                />
                <button
                  type="button"
                  onClick={() => setValue("image", null)}
                  className="btn btn-circle btn-xs btn-error text-white absolute -top-2 -right-2"
                  title="Remove photo"
                >
                  <FaTimes />
                </button>
              </div>
            )}
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary text-white w-full rounded-full"
          >
            {loading ? (
              <span className="loading loading-spinner loading-sm"></span>
            ) : (
              "Submit Report"
            )}
          </button>
        </form>
      </div>
    </div>
  );
};

export default ReportIssue;
