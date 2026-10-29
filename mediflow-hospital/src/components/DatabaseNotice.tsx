export default function DatabaseNotice({ message }: { message: string; }) {
  return (
    <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-900">
      {message}
    </p>
  );
}
