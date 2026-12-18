export interface AuthCredentials {
  mode: "login" | "register";
  name: string;
  email: string;
  password: string;
}
