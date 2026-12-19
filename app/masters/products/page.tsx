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
          key: "name",
          label: "Product Name",
          subLabel: "item",
          placeholder: "Enter product name...",
          required: true,
          colSpan: 2,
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
