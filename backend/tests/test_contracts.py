import unittest
from datetime import date
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import Session

test_engine = create_engine('sqlite:///:memory:')
with patch('sqlalchemy.create_engine', return_value=test_engine):
    from app import main
    from app.models import Cliente, Contrato, Servico, CONTRACT_SERVICES, SERVICE_CATEGORIES


class ContractTests(unittest.TestCase):
    def setUp(self):
        main.Base.metadata.create_all(test_engine)
        self.db = Session(test_engine)
        self.client = Cliente(nome='Condominio', endereco='Rua A', telefone='123')
        self.db.add(self.client)
        self.db.commit()

    def tearDown(self):
        self.db.close()
        main.Base.metadata.drop_all(test_engine)

    def payload(self, **changes):
        values = dict(servicos={k: v[:] for k, v in CONTRACT_SERVICES.items()},
                      data_inicio=date(2026, 8, 31), periodo_meses=6)
        return main.ContratoIn(**(values | changes))

    def test_create_update_and_read_contract(self):
        contract = main.salvar_contrato(self.client.id, self.payload(), self.db)
        self.assertEqual(contract.data_vencimento, date(2027, 2, 28))
        contract_id = contract.id
        updated = main.salvar_contrato(self.client.id, self.payload(periodo_meses=3), self.db)
        self.assertEqual(updated.id, contract_id)
        self.assertEqual(updated.data_vencimento, date(2026, 11, 30))
        self.assertEqual(self.db.query(Contrato).count(), 1)
        detail = main.obter_cliente(self.client.id, self.db)
        self.assertEqual(detail['contrato'].servicos, CONTRACT_SERVICES)

    def test_reject_invalid_contracts(self):
        for changes in [dict(periodo_meses=12), dict(servicos={}),
                        dict(servicos={'invalid': ['invalid']}),
                        dict(servicos={next(iter(CONTRACT_SERVICES)): []})]:
            with self.assertRaises(HTTPException):
                main.salvar_contrato(self.client.id, self.payload(**changes), self.db)

    def test_migration_preserves_existing_records_and_can_repeat(self):
        self.db.close()
        with test_engine.begin() as connection:
            connection.execute(text('DROP INDEX ix_servicos_causa'))
            connection.execute(text('ALTER TABLE servicos DROP COLUMN causa'))
            connection.execute(text('ALTER TABLE clientes DROP COLUMN cidade'))
        main.startup_migrations()
        main.startup_migrations()
        self.assertIn('causa', {c['name'] for c in inspect(test_engine).get_columns('servicos')})
        self.assertIn('cidade', {c['name'] for c in inspect(test_engine).get_columns('clientes')})
        self.assertEqual(self.db.query(Cliente).count(), 1)

    def test_create_and_edit_client_city(self):
        created = main.criar_cliente(main.ClienteIn(nome='Novo', cidade='Rio de Janeiro'), self.db)
        self.assertEqual(main.ClienteOut.model_validate(created).cidade, 'Rio de Janeiro')
        updated = main.editar_cliente(created.id, main.ClienteIn(nome='Novo', cidade='Niteroi'), self.db)
        self.assertEqual(main.obter_cliente(updated.id, self.db)['cliente'].cidade, 'Niteroi')

    def test_unified_numbering_is_stable_and_preserves_links(self):
        self.client.numero_contrato = 'PROP-900'
        self.db.add(Cliente(id=50, nome='Outro', endereco='', telefone=''))
        self.db.commit()
        main.startup_migrations()
        self.db.expire_all()
        self.assertEqual(self.client.numero_contrato, '001')
        self.assertEqual(self.db.get(Cliente, 50).numero_contrato, '002')
        self.assertIn('PROP-900', self.client.dados_legados)
        main.startup_migrations()
        created = main.criar_cliente(main.ClienteIn(nome='Terceiro'), self.db)
        self.assertEqual(created.numero_contrato, '003')
        updated = main.editar_cliente(created.id, main.ClienteIn(nome='Editado', numero_contrato='999'), self.db)
        self.assertEqual(updated.numero_contrato, '003')
        self.db.delete(self.db.get(Cliente, 50))
        self.db.commit()
        another = main.criar_cliente(main.ClienteIn(nome='Quarto'), self.db)
        self.assertEqual(another.numero_contrato, '004')
        self.assertEqual(self.client.id, 1)

    def test_delete_only_scheduled_services(self):
        category = next(iter(SERVICE_CATEGORIES))
        scheduled = Servico(cliente_id=self.client.id, categoria=category,
                            tipo_servico=SERVICE_CATEGORIES[category][0],
                            data_agendamento=date(2026, 10, 24), status='Agendado')
        completed = Servico(cliente_id=self.client.id, categoria=category,
                            tipo_servico=SERVICE_CATEGORIES[category][0],
                            data_agendamento=date(2026, 10, 24), status='Realizado')
        self.db.add_all([scheduled, completed])
        self.db.commit()
        scheduled_id = scheduled.id
        self.assertEqual(main.excluir_servico(scheduled_id, self.db), {'ok': True})
        self.assertIsNone(self.db.get(Servico, scheduled_id))
        self.assertIsNotNone(self.db.get(Cliente, self.client.id))
        with self.assertRaises(HTTPException) as missing:
            main.excluir_servico(scheduled_id, self.db)
        self.assertEqual(missing.exception.status_code, 404)
        with self.assertRaises(HTTPException) as invalid:
            main.excluir_servico(completed.id, self.db)
        self.assertEqual(invalid.exception.status_code, 400)
        self.assertIsNotNone(self.db.get(Servico, completed.id))

    def test_corner_week_month_year_and_financial_scope(self):
        category = next(iter(SERVICE_CATEGORIES))
        rows = [(date(2025, 12, 29), 'Pago', 100),
                (date(2026, 1, 1), 'Agendado', 200),
                (date(2026, 1, 4), 'Cancelado', 900),
                (date(2026, 1, 5), 'Realizado', 50),
                (date(2026, 2, 1), 'Pago', 80),
                (date(2027, 1, 1), 'Pago', 1000)]
        for day, status, value in rows:
            self.db.add(Servico(cliente_id=self.client.id, categoria=category,
                                tipo_servico=SERVICE_CATEGORIES[category][0],
                                data_agendamento=day, status=status, valor=value,
                                causa='Refor\u00e7o' if value == 200 else 'Contrato'))
        self.db.commit()
        main.salvar_contrato(self.client.id, self.payload(data_inicio=date(2025, 10, 1), periodo_meses=3), self.db)
        week = main.dashboard('semana', date(2026, 1, 1), self.db)
        self.assertEqual((week['inicio'], week['fim']), ('2025-12-29', '2026-01-04'))
        self.assertEqual(week['servicos'], 3)
        self.assertEqual(week['clientes'], 1)
        self.assertEqual(week['realizados'], 1)
        self.assertEqual(week['reforcos'], 1)
        self.assertEqual(week['recebido'], 100)
        self.assertEqual(week['a_receber'], 200)
        self.assertEqual(week['ticket_medio'], 150)
        self.assertEqual(week['contratos_vencendo']['total'], 1)
        month = main.dashboard('mes', date(2026, 1, 20), self.db)
        self.assertEqual((month['inicio'], month['fim']), ('2026-01-01', '2026-01-31'))
        self.assertEqual(month['servicos'], 3)
        self.assertEqual(month['recebido'], 0)
        self.assertEqual(month['a_receber'], 250)
        self.assertEqual(month['ticket_medio'], 125)
        year = main.dashboard('ano', date(2026, 6, 1), self.db)
        self.assertEqual((year['inicio'], year['fim']), ('2026-01-01', '2026-12-31'))
        self.assertEqual(year['servicos'], 4)
        self.assertEqual(year['recebido'], 80)
        self.assertEqual(year['a_receber'], 250)
        empty = main.dashboard('ano', date(2028, 1, 1), self.db)
        self.assertEqual(empty['servicos'], 0)
        self.assertEqual(empty['ticket_medio'], 0)
        self.assertEqual(empty['contratos_vencendo']['total'], 0)
        leap = main.dashboard('mes', date(2028, 2, 15), self.db)
        self.assertEqual(leap['fim'], '2028-02-29')
        with self.assertRaises(HTTPException):
            main.dashboard('invalid', date(2026, 1, 1), self.db)

    def test_punch_filters_date_and_persists_service_status(self):
        self.client.nome_contato = 'Portaria'
        self.client.complemento = 'Bloco B'
        category = next(iter(SERVICE_CATEGORIES))
        for day in (23, 24, 25):
            self.db.add(Servico(cliente_id=self.client.id, categoria=category,
                                tipo_servico=SERVICE_CATEGORIES[category][0],
                                data_agendamento=date(2026, 10, day), operador='Operador 19',
                                causa='Contrato', observacoes='Avisar na portaria'))
        self.db.commit()
        for day in (23, 24, 25):
            rows = main.agenda(data=date(2026, 10, day), status=None, db=self.db)
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0]['data_agendamento'], date(2026, 10, day))
            self.assertEqual(rows[0]['observacoes'], 'Avisar na portaria')
            self.assertEqual(rows[0]['causa'], 'Contrato')
            self.assertEqual(rows[0]['nome_contato'], 'Portaria')
            self.assertEqual(rows[0]['complemento'], 'Bloco B')
            main.atualizar_status(rows[0]['id'], 'Realizado', self.db)
            self.assertEqual(main.agenda(data=date(2026, 10, day), status=None, db=self.db)[0]['status'], 'Realizado')
        with self.assertRaises(HTTPException):
            main.atualizar_status(rows[0]['id'], 'INVALID', self.db)

    def test_service_causes_and_legacy_data(self):
        category = next(iter(SERVICE_CATEGORIES))
        values = dict(categoria=category, tipo_servico=SERVICE_CATEGORIES[category][0],
                      data_agendamento=date(2026, 10, 24), operador='Operador 19')
        for cause in ('Contrato', 'Refor\u00e7o'):
            service = main.criar_servico(self.client.id, main.ServicoIn(**values, causa=cause), self.db)
            self.assertEqual(main.ServicoOut.model_validate(service).causa, cause)
        with self.assertRaises(HTTPException):
            main.criar_servico(self.client.id, main.ServicoIn(**values, causa='invalid'), self.db)
        legacy = Servico(cliente_id=self.client.id, **values)
        self.db.add(legacy)
        self.db.commit()
        self.assertIsNone(main.ServicoOut.model_validate(legacy).causa)
        main.salvar_contrato(self.client.id, self.payload(periodo_meses=3), self.db)
        self.db.delete(self.client)
        self.db.commit()
        self.assertEqual(self.db.query(Contrato).count(), 0)
        self.assertEqual(self.db.query(Servico).count(), 0)


if __name__ == '__main__':
    unittest.main()
