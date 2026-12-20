
import { useState } from "react";
import {
  CalendarDays,
  Download,
  Filter,
  LoaderCircle,
} from "lucide-react";

const formatDate = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getDateRange = (period) => {
  const today = new Date();
  const end = new Date(today);
  const start = new Date(today);

  switch (period) {
    case "today":
      break;

    case "week": {
      const day = start.getDay();
      start.setDate(start.getDate() - (day === 0 ? 6 : day - 1));
      break;
    }

    case "month":
      start.setDate(1);
      break;

    case "30days":
      start.setDate(start.getDate() - 29);
      break;

    case "year":
      start.setMonth(0, 1);
      break;

    default:
      start.setDate(1);
  }

  return {
    fromDate: formatDate(start),
    toDate: formatDate(end),
  };
};

const presets = [
  { label: "Today", value: "today" },
  { label: "This week", value: "week" },
  { label: "This month", value: "month" },
  { label: "Last 30 days", value: "30days" },
  { label: "This year", value: "year" },
  { label: "Custom range", value: "custom" },
];

export default function DashboardDateFilter({
  onApply,
  onDownload,
  isLoading = false,
  isDownloading = false,
}) {
  const [period, setPeriod] = useState("month");
  const initialRange = getDateRange("month");
  const [fromDate, setFromDate] = useState(initialRange.fromDate);
  const [toDate, setToDate] = useState(initialRange.toDate);

  const handlePeriodChange = (value) => {
    setPeriod(value);

    if (value !== "custom") {
      const range = getDateRange(value);
      setFromDate(range.fromDate);
      setToDate(range.toDate);
    }
  };

  const handleApply = () => {
    if (!fromDate || !toDate || fromDate > toDate) return;

    onApply?.({
      fromDate,
      toDate,
    });
  };

  const handleDownload = () => {
    if (!fromDate || !toDate || fromDate > toDate) return;

    onDownload?.({
      fromDate,
      toDate,
    });
  };

  return (
    <div className="mb-6 rounded-xl border border-gray-200 bg-paper p-4 shadow-sm">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="flex-1 space-y-3">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-gray-500" />
            <div>
              <h3 className="text-sm font-semibold text-gray-900">
                Dashboard overview
              </h3>
              <p className="text-xs text-gray-500">
                Choose a date range to filter your financial data.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {presets.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => handlePeriodChange(item.value)}
                className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                  period === item.value
                    ? "border-[#45b69c] bg-[#eaf8f4] text-[#16876c]"
                    : "border-gray-200 bg-paper text-gray-600 hover:bg-gray-50"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {period === "custom" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">
                  Start date
                </label>
                <input
                  type="date"
                  value={fromDate}
                  max={toDate || undefined}
                  onChange={(event) => setFromDate(event.target.value)}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-[#45b69c]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">
                  End date
                </label>
                <input
                  type="date"
                  value={toDate}
                  min={fromDate || undefined}
                  max={formatDate(new Date())}
                  onChange={(event) => setToDate(event.target.value)}
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-[#45b69c]"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleApply}
            disabled={
              isLoading ||
              !fromDate ||
              !toDate ||
              fromDate > toDate
            }
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#45b69c] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#329d82] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoading ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Filter className="h-4 w-4" />
            )}
            Apply filter
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={
              isDownloading ||
              !fromDate ||
              !toDate ||
              fromDate > toDate
            }
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-200 bg-paper px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isDownloading ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            {isDownloading ? "Downloading..." : "Download PDF"}
          </button>
        </div>
      </div>
    </div>
  );
}
