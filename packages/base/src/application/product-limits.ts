import { formatCentavos } from '@wb-lending/core';
import type { Product } from '../catalog/product.entity';

/** Product amount/tenor limit errors, in integer centavos. Shared by create and counter-offer. */
export function productLimitErrors(product: Product, amountCentavos: number, tenorMonths: number): string[] {
  const errors: string[] = [];
  if (amountCentavos < product.minAmountCentavos || amountCentavos > product.maxAmountCentavos) {
    errors.push(
      `amount must be between ${product.minAmountCentavos} and ${product.maxAmountCentavos} centavos ` +
        `(${formatCentavos(product.minAmountCentavos)} to ${formatCentavos(product.maxAmountCentavos)})`,
    );
  }
  if (tenorMonths < product.minTenorMonths || tenorMonths > product.maxTenorMonths) {
    errors.push(`tenorMonths must be between ${product.minTenorMonths} and ${product.maxTenorMonths}`);
  }
  return errors;
}
