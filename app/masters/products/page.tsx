import { MasterCrudPage } from "@/components/MasterCrudPage";

export default function ProductMasterPage() {
  return (
    <MasterCrudPage
      menuLabel="Masters"
      title="Product Master"
      singularTitle="Product"
      unitLabel="products"
      collectionName="products"
      detailHrefBase="/masters/products"
      fields={[
        {
          key: "shortCode",
          label: "Short Code",
          subLabel: "sc",
          placeholder: "e.g. FCS01",
          required: true,
        },
        {
          key: "name",
          label: "Product Name",
          subLabel: "item",
          placeholder: "Enter product name...",
          required: true,
        },
        {
          key: "category",
          label: "Category",
          subLabel: "group",
          type: "select",
          lookupCollection: "categories",
          placeholder: "Select category...",
          required: true,
        },
        {
          key: "hsnCode",
          label: "HSN Code",
          subLabel: "tax",
          placeholder: "Enter HSN code...",
          required: true,
        },
      ]}
    />
  );
}
