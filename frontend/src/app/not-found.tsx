import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#F4F6F8] flex flex-col items-center justify-center px-4 text-center">
      <div className="max-w-md w-full bg-white p-8 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="w-16 h-16 rounded-full bg-blue-50 text-[#2563EB] flex items-center justify-center mx-auto text-2xl font-bold font-mono">
          404
        </div>
        <div>
          <h1 className="text-xl font-bold text-[#102A43]">Page Not Found</h1>
          <p className="text-sm text-[#64748B] mt-1">
            The page you are looking for does not exist or has been moved.
          </p>
        </div>
        <div className="pt-2 flex justify-center gap-3">
          <Link
            href="/marketplace"
            className="px-4 py-2 text-sm font-semibold text-white bg-[#2563EB] rounded-xl hover:bg-[#102A43] transition-colors"
          >
            Explore Accommodations
          </Link>
          <Link
            href="/workspace"
            className="px-4 py-2 text-sm font-semibold text-[#102A43] bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors"
          >
            Go to Workspace
          </Link>
        </div>
      </div>
    </div>
  );
}
