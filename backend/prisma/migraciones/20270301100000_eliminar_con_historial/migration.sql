-- Eliminar algo con historial lo archiva: deja de verse, pero sus citas, cobros y pagos se conservan.
ALTER TABLE "barberias" ADD COLUMN "eliminada_en" TIMESTAMP(3);
ALTER TABLE "barberos" ADD COLUMN "eliminado_en" TIMESTAMP(3);
ALTER TABLE "servicios" ADD COLUMN "eliminado_en" TIMESTAMP(3);
