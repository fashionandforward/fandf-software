export interface NavSubItem {
  label: string;
  href: string;
  description: string;
  collectionName: string;
}

export interface NavMenuItem {
  id: "masters" | "sales" | "purchase" | "expenses" | "employees" | "settings";
  label: string;
  items: NavSubItem[];
}

export const NAV_MENUS: NavMenuItem[] = [
  {
    id: "masters",
    label: "Masters",
    items: [
      {
        label: "Product Master",
        href: "/masters/products",
        description: "Manage SKU catalog, barcodes, MRP, selling rates, tax slabs, and variants.",
        collectionName: "products",
      },
      {
        label: "Category Master",
        href: "/masters/categories",
        description: "Organize product categories, short codes, and hierarchy.",
        collectionName: "categories",
      },
      {
        label: "Brand Master",
        href: "/masters/brands",
        description: "Manage product brands, labels, and brand-level defaults.",
        collectionName: "brands",
      },
      {
        label: "Customer Master",
        href: "/masters/customers",
        description: "Maintain customer directory, mobile numbers, loyalty, and discount tiers.",
        collectionName: "customers",
      },
      {
        label: "Vendor Master",
        href: "/masters/vendors",
        description: "Manage suppliers, GSTINs, payment terms, and vendor contacts.",
        collectionName: "vendors",
      },
    ],
  },
  {
    id: "sales",
    label: "Sales",
    items: [
      {
        label: "POS",
        href: "/sales/pos",
        description: "Retail billing terminal with barcode scanning, discounts, and multi-mode settlement.",
        collectionName: "sales",
      },
      {
        label: "Sales List",
        href: "/sales/list",
        description: "Sales & invoices directory with search, payment filters, and A4/thermal print.",
        collectionName: "sales",
      },
      {
        label: "Sales Analytics",
        href: "/sales/analytics",
        description: "Revenue trends, payment mode split, category performance, and staff sales insights.",
        collectionName: "sales",
      },
      {
        label: "Credit Analytics",
        href: "/sales/credit-analytics",
        description: "Track pending credit bills, collect partial or full payments, and view credit history.",
        collectionName: "sales",
      },
    ],
  },
  {
    id: "purchase",
    label: "Purchase",
    items: [
      {
        label: "Purchases",
        href: "/purchase/purchases",
        description: "Record vendor purchase bills, stock inward, and cost pricing.",
        collectionName: "purchases",
      },
      {
        label: "Purchase Analysis",
        href: "/purchase/analysis",
        description: "Analyze vendor spend, purchase volume, and margin trends.",
        collectionName: "purchases",
      },
    ],
  },
  {
    id: "expenses",
    label: "Expenses",
    items: [
      {
        label: "Expenses",
        href: "/expenses",
        description: "Record daily store expenses and review Today, Yesterday, Monthly, and Yearly totals.",
        collectionName: "expenses",
      },
    ],
  },
  {
    id: "employees",
    label: "Employee Manager",
    items: [
      {
        label: "Add Employee",
        href: "/employees/add",
        description: "Register new store staff, assign staff codes, roles, and salary details.",
        collectionName: "employees",
      },
      {
        label: "Employees",
        href: "/employees",
        description: "View and manage store employees, staff codes, and active status.",
        collectionName: "employees",
      },
      {
        label: "Employee Attendance",
        href: "/employees/attendance",
        description: "Track daily staff check-in, check-out, and monthly attendance logs.",
        collectionName: "attendance",
      },
      {
        label: "Employee ID Cards",
        href: "/employees/id-cards",
        description: "Generate and print staff ID cards with employee codes and barcodes.",
        collectionName: "employees",
      },
    ],
  },
  {
    id: "settings",
    label: "Settings",
    items: [
      {
        label: "Users and Permissions",
        href: "/settings/users-permissions",
        description: "Manage staff accounts, roles, and module-level access permissions.",
        collectionName: "users",
      },
      {
        label: "Settings",
        href: "/settings",
        description: "Configure store profile, invoice prefix, GST, printer, and system preferences.",
        collectionName: "settings",
      },
    ],
  },
];

export function findNavContext(pathname: string): {
  menu: NavMenuItem;
  item: NavSubItem;
} | null {
  for (const menu of NAV_MENUS) {
    const exact = menu.items.find((item) => item.href === pathname);
    if (exact) {
      return { menu, item: exact };
    }
  }
  return null;
}
