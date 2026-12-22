"use client";

/** Select that submits an associated filter form (linked via the form attribute) on change. */
export function AutoSubmitSelect({
  formId,
  name,
  defaultValue,
  options,
  ariaLabel,
  className,
}: {
  formId: string;
  name: string;
  defaultValue: string;
  options: Array<{ value: string; label: string }>;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <select
      form={formId}
      name={name}
      defaultValue={defaultValue}
      aria-label={ariaLabel}
      onChange={(e) => {
        const form = document.getElementById(formId);
        if (form instanceof HTMLFormElement) form.requestSubmit();
        else e.currentTarget.form?.requestSubmit();
      }}
      className={className ?? "field"}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
