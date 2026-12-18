function Error({ message = 'Something went wrong.' }) {
  return (
    <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
      {message}
    </p>
  )
}

export default Error
