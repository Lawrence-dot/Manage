function Loading({ label = 'Loading…' }) {
  return (
    <div aria-live="polite" className="py-8 text-center text-sm text-slate-500">
      {label}
    </div>
  )
}

export default Loading
