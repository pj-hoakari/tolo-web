import { LocaleSelect } from "@/components/locale-select";
import { ThemeToggle } from "@/components/theme-toggle";
import { LogoutButton } from "@/features/auth/LogoutButton";
import { ManagementPwaInstall } from "./ManagementPwa";

export function ManagementControls({
  install = false,
  logout = true,
}: {
  install?: boolean;
  logout?: boolean;
}) {
  return (
    <>
      {install && <ManagementPwaInstall />}
      <LocaleSelect />
      <ThemeToggle />
      {logout && <LogoutButton />}
    </>
  );
}
