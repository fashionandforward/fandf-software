import { MasterCrudPage } from "@/components/MasterCrudPage";

export default function CustomerMasterPage() {
  return (
    <MasterCrudPage
      menuLabel="Masters"
      title="Customer Master"
      singularTitle="Customer"
      unitLabel="customers"
      collectionName="customers"
      fields={[
        {
          key: "name",
          label: "Customer Name",
          subLabel: "buyer",
          placeholder: "Enter customer full name...",
          required: true,
        },
        {
          key: "phone",
          label: "Mobile / Phone",
          subLabel: "contact",
          type: "tel",
          placeholder: "Enter 10-digit mobile number...",
          required: true,
        },
        {
          key: "email",
          label: "Email",
          subLabel: "optional",
          type: "email",
          placeholder: "Enter email address...",
        },
        {
          key: "gstin",
          label: "GSTIN",
          subLabel: "tax",
          placeholder: "Enter GSTIN (if applicable)...",
        },
        {
          key: "city",
          label: "City / State",
          subLabel: "location",
          placeholder: "Enter city or state...",
        },
        {
          key: "discountPercent",
          label: "Discount %",
          subLabel: "default",
          type: "number",
          placeholder: "0",
        },
        {
          key: "address",
          label: "Address",
          subLabel: "billing",
          placeholder: "Enter full street address...",
          colSpan: 2,
        },
      ]}
    />
  );
}
