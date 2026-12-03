-- updated_at automático em todas as tabelas que têm a coluna.
do $$
declare t text;
begin
  foreach t in array array[
    'empresas', 'programas', 'acoes', 'metricas', 'formularios', 'formulario_versoes', 'perguntas',
    'coletas', 'respostas', 'respostas_itens', 'indicadores_externos', 'configuracoes'
  ] loop
    execute format(
      'create trigger tocar_updated_at before update on ninho.%I for each row execute function ninho.tocar_updated_at()', t);
  end loop;
end $$;
