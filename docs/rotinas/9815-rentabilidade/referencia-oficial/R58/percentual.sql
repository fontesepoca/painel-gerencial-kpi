SELECT decode(Sum(NVL(VLVENDA,0) - NVL(VLDEVOLUCAO,0)),0,0,  (sum(DESPESAS) / Sum(NVL(VLVENDA,0) - NVL(VLDEVOLUCAO,0))) * 100 ) as Perc_Desp 
  FROM ( 
  SELECT SUM( DECODE(PCNFSAID.CONDVENDA, 8, PCNFSAID.VLTOTAL, PCNFSAID.VLTOTGER) ) VLVENDA, 0 as VLDEVOLUCAO, 0 as DESPESAS 
   FROM PCNFSAID, PCCLIENT 
  WHERE PCNFSAID.CODCLI =  PCCLIENT.CODCLI 
    AND PCNFSAID.DTCANCEL IS NULL 
    And (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '12' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
    AND PCNFSAID.CONDVENDA IN (1,3,5,6,8) 
    AND PCNFSAID.DTSAIDA between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
    AND PCNFSAID.CODFISCAL NOT IN (522,622,722,532,632,732) 
    AND PCNFSAID.CODFILIAL IN ('12') 
  UNION ALL 
      SELECT 0 as VLVENDA,  SUM(NVL(PCESTCOM.VLDEVOLUCAO,0)) VLDEVOLUCAO, 0 as DESPESAS 
       FROM PCNFENT,PCESTCOM, PCCLIENT 
      WHERE PCNFENT.NUMTRANSENT = PCESTCOM.NUMTRANSENT 
        AND PCNFENT.codfornec = PCCLient.codCli 
        AND (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '12' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
        AND PCNFENT.TIPODESCARGA IN ('6','7') 
        AND PCNFENT.CODFISCAL IN (131,132,231,232,199,299) 
        AND PCNFENT.CODFILIAL IN ('12') 
        AND PCNFENT.DTENT between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
  UNION ALL 
      SELECT  0 as VLVENDA, 0 as VLDEVOLUCAO, SUM(VPAGO) as DESPESAS 
      FROM 
      ( 
      SELECT L.VPAGO 
        FROM  PCLANC L, PCCONTA C 
       WHERE  L.DTPAGTO between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
         AND  L.CODCONTA = C.CODCONTA 
         AND  C.CODCONTA IN (select CODGRUCONTA from EPCPARDRE 
                   where ID < (select ID from EPCPARDRE where UPPER(Grupo) = 'TOTAL DAS DESPESAS') 
                     and CODGRUCONTA > 0) 
         AND  L.CODFILIAL in ('12') 
      ) 
   UNION ALL 
  SELECT SUM( DECODE(PCNFSAID.CONDVENDA, 8, PCNFSAID.VLTOTAL, PCNFSAID.VLTOTGER) ) VLVENDA, 0 as VLDEVOLUCAO, 0 as DESPESAS 
   FROM PCNFSAID, PCCLIENT 
  WHERE PCNFSAID.CODCLI =  PCCLIENT.CODCLI 
    AND PCNFSAID.DTCANCEL IS NULL 
    And (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '28' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
    AND PCNFSAID.CONDVENDA IN (1,3,5,6,8) 
    AND PCNFSAID.DTSAIDA between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
    AND PCNFSAID.CODFISCAL NOT IN (522,622,722,532,632,732) 
    AND PCNFSAID.CODFILIAL IN ('28') 
  UNION ALL 
      SELECT 0 as VLVENDA,  SUM(NVL(PCESTCOM.VLDEVOLUCAO,0)) VLDEVOLUCAO, 0 as DESPESAS 
       FROM PCNFENT,PCESTCOM, PCCLIENT 
      WHERE PCNFENT.NUMTRANSENT = PCESTCOM.NUMTRANSENT 
        AND PCNFENT.codfornec = PCCLient.codCli 
        AND (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '28' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
        AND PCNFENT.TIPODESCARGA IN ('6','7') 
        AND PCNFENT.CODFISCAL IN (131,132,231,232,199,299) 
        AND PCNFENT.CODFILIAL IN ('28') 
        AND PCNFENT.DTENT between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
  UNION ALL 
      SELECT  0 as VLVENDA, 0 as VLDEVOLUCAO, SUM(VPAGO) as DESPESAS 
      FROM 
      ( 
      SELECT L.VPAGO 
        FROM  PCLANC L, PCCONTA C 
       WHERE  L.DTPAGTO between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
         AND  L.CODCONTA = C.CODCONTA 
         AND  C.CODCONTA IN (select CODGRUCONTA from EPCPARDRE 
                   where ID < (select ID from EPCPARDRE where UPPER(Grupo) = 'TOTAL DAS DESPESAS') 
                     and CODGRUCONTA > 0) 
         AND  L.CODFILIAL in ('28') 
      ) 
   UNION ALL 
  SELECT SUM( DECODE(PCNFSAID.CONDVENDA, 8, PCNFSAID.VLTOTAL, PCNFSAID.VLTOTGER) ) VLVENDA, 0 as VLDEVOLUCAO, 0 as DESPESAS 
   FROM PCNFSAID, PCCLIENT 
  WHERE PCNFSAID.CODCLI =  PCCLIENT.CODCLI 
    AND PCNFSAID.DTCANCEL IS NULL 
    And (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '7' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
    AND PCNFSAID.CONDVENDA IN (1,3,5,6,8) 
    AND PCNFSAID.DTSAIDA between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
    AND PCNFSAID.CODFISCAL NOT IN (522,622,722,532,632,732) 
    AND PCNFSAID.CODFILIAL IN ('7') 
  UNION ALL 
      SELECT 0 as VLVENDA,  SUM(NVL(PCESTCOM.VLDEVOLUCAO,0)) VLDEVOLUCAO, 0 as DESPESAS 
       FROM PCNFENT,PCESTCOM, PCCLIENT 
      WHERE PCNFENT.NUMTRANSENT = PCESTCOM.NUMTRANSENT 
        AND PCNFENT.codfornec = PCCLient.codCli 
        AND (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '7' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
        AND PCNFENT.TIPODESCARGA IN ('6','7') 
        AND PCNFENT.CODFISCAL IN (131,132,231,232,199,299) 
        AND PCNFENT.CODFILIAL IN ('7') 
        AND PCNFENT.DTENT between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
  UNION ALL 
      SELECT  0 as VLVENDA, 0 as VLDEVOLUCAO, SUM(VPAGO) as DESPESAS 
      FROM 
      ( 
      SELECT L.VPAGO 
        FROM  PCLANC L, PCCONTA C 
       WHERE  L.DTPAGTO between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
         AND  L.CODCONTA = C.CODCONTA 
         AND  C.CODCONTA IN (select CODGRUCONTA from EPCPARDRE 
                   where ID < (select ID from EPCPARDRE where UPPER(Grupo) = 'TOTAL DAS DESPESAS') 
                     and CODGRUCONTA > 0) 
         AND  L.CODFILIAL in ('7') 
      ) 
   UNION ALL 
  SELECT SUM( DECODE(PCNFSAID.CONDVENDA, 8, PCNFSAID.VLTOTAL, PCNFSAID.VLTOTGER) ) VLVENDA, 0 as VLDEVOLUCAO, 0 as DESPESAS 
   FROM PCNFSAID, PCCLIENT 
  WHERE PCNFSAID.CODCLI =  PCCLIENT.CODCLI 
    AND PCNFSAID.DTCANCEL IS NULL 
    And (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '25' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
    AND PCNFSAID.CONDVENDA IN (1,3,5,6,8) 
    AND PCNFSAID.DTSAIDA between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
    AND PCNFSAID.CODFISCAL NOT IN (522,622,722,532,632,732) 
    AND PCNFSAID.CODFILIAL IN ('25') 
  UNION ALL 
      SELECT 0 as VLVENDA,  SUM(NVL(PCESTCOM.VLDEVOLUCAO,0)) VLDEVOLUCAO, 0 as DESPESAS 
       FROM PCNFENT,PCESTCOM, PCCLIENT 
      WHERE PCNFENT.NUMTRANSENT = PCESTCOM.NUMTRANSENT 
        AND PCNFENT.codfornec = PCCLient.codCli 
        AND (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '25' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
        AND PCNFENT.TIPODESCARGA IN ('6','7') 
        AND PCNFENT.CODFISCAL IN (131,132,231,232,199,299) 
        AND PCNFENT.CODFILIAL IN ('25') 
        AND PCNFENT.DTENT between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
  UNION ALL 
      SELECT  0 as VLVENDA, 0 as VLDEVOLUCAO, SUM(VPAGO) as DESPESAS 
      FROM 
      ( 
      SELECT L.VPAGO 
        FROM  PCLANC L, PCCONTA C 
       WHERE  L.DTPAGTO between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
         AND  L.CODCONTA = C.CODCONTA 
         AND  C.CODCONTA IN (select CODGRUCONTA from EPCPARDRE 
                   where ID < (select ID from EPCPARDRE where UPPER(Grupo) = 'TOTAL DAS DESPESAS') 
                     and CODGRUCONTA > 0) 
         AND  L.CODFILIAL in ('25') 
      ) 
   UNION ALL 
  SELECT SUM( DECODE(PCNFSAID.CONDVENDA, 8, PCNFSAID.VLTOTAL, PCNFSAID.VLTOTGER) ) VLVENDA, 0 as VLDEVOLUCAO, 0 as DESPESAS 
   FROM PCNFSAID, PCCLIENT 
  WHERE PCNFSAID.CODCLI =  PCCLIENT.CODCLI 
    AND PCNFSAID.DTCANCEL IS NULL 
    And (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '24' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
    AND PCNFSAID.CONDVENDA IN (1,3,5,6,8) 
    AND PCNFSAID.DTSAIDA between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
    AND PCNFSAID.CODFISCAL NOT IN (522,622,722,532,632,732) 
    AND PCNFSAID.CODFILIAL IN ('24') 
  UNION ALL 
      SELECT 0 as VLVENDA,  SUM(NVL(PCESTCOM.VLDEVOLUCAO,0)) VLDEVOLUCAO, 0 as DESPESAS 
       FROM PCNFENT,PCESTCOM, PCCLIENT 
      WHERE PCNFENT.NUMTRANSENT = PCESTCOM.NUMTRANSENT 
        AND PCNFENT.codfornec = PCCLient.codCli 
        AND (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '24' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
        AND PCNFENT.TIPODESCARGA IN ('6','7') 
        AND PCNFENT.CODFISCAL IN (131,132,231,232,199,299) 
        AND PCNFENT.CODFILIAL IN ('24') 
        AND PCNFENT.DTENT between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
  UNION ALL 
      SELECT  0 as VLVENDA, 0 as VLDEVOLUCAO, SUM(VPAGO) as DESPESAS 
      FROM 
      ( 
      SELECT L.VPAGO 
        FROM  PCLANC L, PCCONTA C 
       WHERE  L.DTPAGTO between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
         AND  L.CODCONTA = C.CODCONTA 
         AND  C.CODCONTA IN (select CODGRUCONTA from EPCPARDRE 
                   where ID < (select ID from EPCPARDRE where UPPER(Grupo) = 'TOTAL DAS DESPESAS') 
                     and CODGRUCONTA > 0) 
         AND  L.CODFILIAL in ('24') 
      ) 
   UNION ALL 
  SELECT SUM( DECODE(PCNFSAID.CONDVENDA, 8, PCNFSAID.VLTOTAL, PCNFSAID.VLTOTGER) ) VLVENDA, 0 as VLDEVOLUCAO, 0 as DESPESAS 
   FROM PCNFSAID, PCCLIENT 
  WHERE PCNFSAID.CODCLI =  PCCLIENT.CODCLI 
    AND PCNFSAID.DTCANCEL IS NULL 
    And (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '34' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
    AND PCNFSAID.CONDVENDA IN (1,3,5,6,8) 
    AND PCNFSAID.DTSAIDA between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
    AND PCNFSAID.CODFISCAL NOT IN (522,622,722,532,632,732) 
    AND PCNFSAID.CODFILIAL IN ('34') 
  UNION ALL 
      SELECT 0 as VLVENDA,  SUM(NVL(PCESTCOM.VLDEVOLUCAO,0)) VLDEVOLUCAO, 0 as DESPESAS 
       FROM PCNFENT,PCESTCOM, PCCLIENT 
      WHERE PCNFENT.NUMTRANSENT = PCESTCOM.NUMTRANSENT 
        AND PCNFENT.codfornec = PCCLient.codCli 
        AND (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '34' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
        AND PCNFENT.TIPODESCARGA IN ('6','7') 
        AND PCNFENT.CODFISCAL IN (131,132,231,232,199,299) 
        AND PCNFENT.CODFILIAL IN ('34') 
        AND PCNFENT.DTENT between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
  UNION ALL 
      SELECT  0 as VLVENDA, 0 as VLDEVOLUCAO, SUM(VPAGO) as DESPESAS 
      FROM 
      ( 
      SELECT L.VPAGO 
        FROM  PCLANC L, PCCONTA C 
       WHERE  L.DTPAGTO between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
         AND  L.CODCONTA = C.CODCONTA 
         AND  C.CODCONTA IN (select CODGRUCONTA from EPCPARDRE 
                   where ID < (select ID from EPCPARDRE where UPPER(Grupo) = 'TOTAL DAS DESPESAS') 
                     and CODGRUCONTA > 0) 
         AND  L.CODFILIAL in ('34') 
      ) 
   UNION ALL 
  SELECT SUM( DECODE(PCNFSAID.CONDVENDA, 8, PCNFSAID.VLTOTAL, PCNFSAID.VLTOTGER) ) VLVENDA, 0 as VLDEVOLUCAO, 0 as DESPESAS 
   FROM PCNFSAID, PCCLIENT 
  WHERE PCNFSAID.CODCLI =  PCCLIENT.CODCLI 
    AND PCNFSAID.DTCANCEL IS NULL 
    And (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '35' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
    AND PCNFSAID.CONDVENDA IN (1,3,5,6,8) 
    AND PCNFSAID.DTSAIDA between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
    AND PCNFSAID.CODFISCAL NOT IN (522,622,722,532,632,732) 
    AND PCNFSAID.CODFILIAL IN ('35') 
  UNION ALL 
      SELECT 0 as VLVENDA,  SUM(NVL(PCESTCOM.VLDEVOLUCAO,0)) VLDEVOLUCAO, 0 as DESPESAS 
       FROM PCNFENT,PCESTCOM, PCCLIENT 
      WHERE PCNFENT.NUMTRANSENT = PCESTCOM.NUMTRANSENT 
        AND PCNFENT.codfornec = PCCLient.codCli 
        AND (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '35' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
        AND PCNFENT.TIPODESCARGA IN ('6','7') 
        AND PCNFENT.CODFISCAL IN (131,132,231,232,199,299) 
        AND PCNFENT.CODFILIAL IN ('35') 
        AND PCNFENT.DTENT between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
  UNION ALL 
      SELECT  0 as VLVENDA, 0 as VLDEVOLUCAO, SUM(VPAGO) as DESPESAS 
      FROM 
      ( 
      SELECT L.VPAGO 
        FROM  PCLANC L, PCCONTA C 
       WHERE  L.DTPAGTO between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
         AND  L.CODCONTA = C.CODCONTA 
         AND  C.CODCONTA IN (select CODGRUCONTA from EPCPARDRE 
                   where ID < (select ID from EPCPARDRE where UPPER(Grupo) = 'TOTAL DAS DESPESAS') 
                     and CODGRUCONTA > 0) 
         AND  L.CODFILIAL in ('35') 
      ) 
   UNION ALL 
  SELECT SUM( DECODE(PCNFSAID.CONDVENDA, 8, PCNFSAID.VLTOTAL, PCNFSAID.VLTOTGER) ) VLVENDA, 0 as VLDEVOLUCAO, 0 as DESPESAS 
   FROM PCNFSAID, PCCLIENT 
  WHERE PCNFSAID.CODCLI =  PCCLIENT.CODCLI 
    AND PCNFSAID.DTCANCEL IS NULL 
    And (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '27' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
    AND PCNFSAID.CONDVENDA IN (1,3,5,6,8) 
    AND PCNFSAID.DTSAIDA between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
    AND PCNFSAID.CODFISCAL NOT IN (522,622,722,532,632,732) 
    AND PCNFSAID.CODFILIAL IN ('27') 
  UNION ALL 
      SELECT 0 as VLVENDA,  SUM(NVL(PCESTCOM.VLDEVOLUCAO,0)) VLDEVOLUCAO, 0 as DESPESAS 
       FROM PCNFENT,PCESTCOM, PCCLIENT 
      WHERE PCNFENT.NUMTRANSENT = PCESTCOM.NUMTRANSENT 
        AND PCNFENT.codfornec = PCCLient.codCli 
        AND (( PCCLIENT.CodCliPrinc not in (select 0 as codcli from dual union select codcli from cliente_especial where codfil = '27' AND mostra_dre = 'N')) OR ( PCCLient.CodCliPrinc is null )) 
        AND PCNFENT.TIPODESCARGA IN ('6','7') 
        AND PCNFENT.CODFISCAL IN (131,132,231,232,199,299) 
        AND PCNFENT.CODFILIAL IN ('27') 
        AND PCNFENT.DTENT between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
  UNION ALL 
      SELECT  0 as VLVENDA, 0 as VLDEVOLUCAO, SUM(VPAGO) as DESPESAS 
      FROM 
      ( 
      SELECT L.VPAGO 
        FROM  PCLANC L, PCCONTA C 
       WHERE  L.DTPAGTO between To_Date('01/09/2026','dd/mm/yyyy') AND To_Date('30/11/2026','dd/mm/yyyy') 
         AND  L.CODCONTA = C.CODCONTA 
         AND  C.CODCONTA IN (select CODGRUCONTA from EPCPARDRE 
                   where ID < (select ID from EPCPARDRE where UPPER(Grupo) = 'TOTAL DAS DESPESAS') 
                     and CODGRUCONTA > 0) 
         AND  L.CODFILIAL in ('27') 
      ) 
)
