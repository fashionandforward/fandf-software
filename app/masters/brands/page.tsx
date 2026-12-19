import { MasterCrudPage } from "@/components/MasterCrudPage";

export default function BrandMasterPage() {
  return (
    <MasterCrudPage
      menuLabel="Masters"
      title="Brand Master"
      singularTitle="Brand"
      unitLabel="brands"
      collectionName="brands"
      fields={[
        {
          key: "name",
          label: "Brand Name",
          subLabel: "name",
          placeholder: "Enter brand name...",
          required: true,
          colSpan: 2,
        },
      ]}
    />
  );
}
