/** Rótulo em português do papel de acesso (app_role), para badges e menus. */
export function getRoleLabel(role?: string | null) {
  if (!role) return "";
  if (role === "admin") return "Administrador";
  if (role === "member") return "Membro";
  return role.charAt(0).toUpperCase() + role.slice(1);
}
