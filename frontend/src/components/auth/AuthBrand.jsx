export default function AuthBrand({ subtitle }) {
  return (
    <div className="mb-6 text-center">
      <h1 className="text-2xl font-bold text-foreground tracking-tight">
        InvoiceForge
      </h1>

      {subtitle && (
        <p className="mt-1.5 text-sm text-muted-foreground">
          {subtitle}
        </p>
      )}
    </div>
  );
}
