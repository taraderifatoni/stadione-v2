import { encryptField } from "../../../../src/lib/juara/field-crypto.ts"
const key = Buffer.from("7pAVXXUtK5UaXvTUFeO/GWwuC3+QozxOsdhN7K1RbUA=", "base64")
const club = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
const blob = encryptField(JSON.stringify({ equity: 16000000000 }), key, "v1", club,
  "juara_clubs", "vision_finance_enc", club)
console.log("\\x" + blob.toString("hex"))
