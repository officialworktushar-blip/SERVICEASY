export type ActionResult = {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  message?: string;
  auditWarning?: boolean;
};

export type VendorActionResult = {
  ok: boolean;
  message: string;
  error?: string;
  fieldErrors?: Record<string, string>;
};

export type VendorRegisterResult = VendorActionResult & {
  needsConfirmation?: boolean;
  redirectTo?: string | null;
};

export type VendorDriverLoginResult = VendorActionResult & {
  credentials?: {
    email: string;
    password: string;
  };
};

export type VendorBulkActionResult = VendorActionResult & {
  createdCount?: number;
  failedRows?: number[];
};
