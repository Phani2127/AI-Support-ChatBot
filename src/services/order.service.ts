import { prisma } from "../config/prisma.js";

export interface Order {
  order_number: string;
  customer_name: string;
  status: string;
  total_amount: string;
}

export async function getOrderStatus(
  orderNumber: string
): Promise<Order | null> {
  const order = await prisma.order.findUnique({
    where: { orderNumber },
    select: {
      orderNumber: true,
      customerName: true,
      status: true,
      totalAmount: true,
    },
  });

  if (!order) {
    return null;
  }

  return {
    order_number: order.orderNumber,
    customer_name: order.customerName,
    status: order.status,
    // Decimals were returned as strings by the pg driver; keep that contract.
    total_amount: order.totalAmount?.toFixed(2) ?? "",
  };
}
