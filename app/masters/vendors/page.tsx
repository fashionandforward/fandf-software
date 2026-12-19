import { MasterCrudPage } from "@/components/MasterCrudPage";

export default function VendorMasterPage() {
  return (
    <MasterCrudPage
      menuLabel="Masters"
      title="Vendor Master"
      singularTitle="Vendor"
      unitLabel="vendors"
      collectionName="vendors"
      fields={[
        {
          key: "name",
          label: "Vendor Name",
          subLabel: "supplier",
          placeholder: "Enter vendor / company name...",
          required: true,
        },
        {
          key: "contactPerson",
          label: "Contact Person",
          subLabel: "rep",
          placeholder: "Enter contact person name...",
        },
        {
          key: "phone",
          label: "Mobile / Phone",
          subLabel: "contact",
          type: "tel",
          placeholder: "Enter mobile / phone number...",
          required: true,
        },
        {
          key: "email",
          label: "Email",
          subLabel: "optional",
          type: "email",
          placeholder: "Enter vendor email...",
        },
        {
          key: "gstin",
          label: "GSTIN",
          subLabel: "tax",
          placeholder: "Enter vendor GSTIN...",
        },
        {
          key: "city",
          label: "City / State",
          subLabel: "location",
          placeholder: "Enter city or state...",
        },
        {
          key: "paymentTerms",
          label: "Payment Terms",
          subLabel: "credit",
          placeholder: "e.g. Net 30, Cash, UPI...",
        },
        {
          key: "address",
          label: "Address",
          subLabel: "office",
          placeholder: "Enter vendor street address...",
        },
      ]}
    />
  );
}
