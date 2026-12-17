import { exigirAdmin } from "@/lib/auth";
import { SubMenu } from "./submenu";

// Configuração é só do administrador. O RLS do banco garante o mesmo mesmo se alguém chamar a API direto.
export default async function ConfiguracaoLayout({ children }: { children: React.ReactNode }) {
  await exigirAdmin();
  return (
    <>
      <SubMenu />
      {children}
    </>
  );
}
