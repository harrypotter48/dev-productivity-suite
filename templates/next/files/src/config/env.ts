import pkg from "../../package.json";

export const env = {
  appName: process.env.NEXT_PUBLIC_APP_NAME ?? pkg.name,
};
