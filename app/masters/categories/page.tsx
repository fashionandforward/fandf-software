import { MasterCrudPage } from "@/components/MasterCrudPage";

export default function CategoryMasterPage() {
  return (
    <MasterCrudPage
      menuLabel="Masters"
      title="Category Master"
      singularTitle="Category"
      unitLabel="categories"
      collectionName="categories"
      fields={[
        {
          key: "name",
          label: "Category Name",
          subLabel: "name",
          placeholder: "Enter category name...",
          required: true,
          colSpan: 2,
        },
      ]}
    />
  );
}
