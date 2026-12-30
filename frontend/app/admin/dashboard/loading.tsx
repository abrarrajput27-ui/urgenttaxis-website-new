export default function DashboardLoading() {
  return (
    <div className="min-h-screen bg-[#F4F7FB] p-4 sm:p-6 space-y-4 animate-pulse">
      <div className="flex items-center justify-between bg-white border border-slate-200 rounded-2xl p-4">
        <div className="space-y-2">
          <div className="h-6 w-40 bg-slate-200 rounded-lg" />
          <div className="h-3.5 w-64 bg-slate-100 rounded-lg" />
        </div>
        <div className="h-9 w-28 bg-blue-100 rounded-xl" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
            <div className="h-3 w-24 bg-slate-100 rounded" />
            <div className="h-7 w-16 bg-slate-200 rounded" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="h-56 bg-white border border-slate-200 rounded-2xl" />
        <div className="h-56 bg-white border border-slate-200 rounded-2xl" />
      </div>
    </div>
  );
}
