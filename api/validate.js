/** Shared checks for CEOTR enquiry endpoints. No secrets belong here. */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEnquiry(body, requiredFields) {
  const errors = [];
  const input = body && typeof body === "object" ? body : {};
  for (const field of requiredFields) {
    const value = input[field];
    if (typeof value !== "string" || !value.trim()) {
      errors.push(`${field} is required`);
    }
  }
  if (typeof input.email === "string" && input.email.trim() && !EMAIL.test(input.email.trim())) {
    errors.push("email is invalid");
  }
  return errors;
}
