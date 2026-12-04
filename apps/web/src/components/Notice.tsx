export const Notice = ({ error, ok }: { error?: string; ok?: string }) =>
  error ? <p role="alert" className="my-2 text-sm text-red-700">{error}</p> : ok ? <p role="status" className="my-2 text-sm text-teal-800">{ok}</p> : null;
