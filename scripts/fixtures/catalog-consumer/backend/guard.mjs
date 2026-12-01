import { registerHooks } from "node:module";

const forbidden =
  /(?:^|\/)(?:react|react-dom|@zircon-labs\/primitives)(?:\/|$)|\.css(?:[?#]|$)/;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (forbidden.test(specifier)) {
      throw new Error(`La entrada raíz intentó resolver ${specifier}`);
    }
    const result = nextResolve(specifier, context);
    if (forbidden.test(result.url)) {
      throw new Error(`La entrada raíz intentó cargar ${result.url}`);
    }
    return result;
  },
});
