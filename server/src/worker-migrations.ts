/** Migrações embutidas no Worker. Um teste confere esta lista com `drizzle/meta/_journal.json`. */
import m0000 from '../drizzle/0000_friendly_network.sql';
import m0001 from '../drizzle/0001_motionless_silver_surfer.sql';
import m0002 from '../drizzle/0002_needy_triton.sql';
import m0003 from '../drizzle/0003_romantic_gateway.sql';
import m0004 from '../drizzle/0004_sour_obadiah_stane.sql';
import m0005 from '../drizzle/0005_fantastic_cassandra_nova.sql';
import m0006 from '../drizzle/0006_slimy_nekra.sql';
import m0007 from '../drizzle/0007_noisy_nighthawk.sql';
import m0008 from '../drizzle/0008_odd_pixie.sql';
import m0009 from '../drizzle/0009_outgoing_energizer.sql';
import m0010 from '../drizzle/0010_white_tony_stark.sql';
import m0011 from '../drizzle/0011_heavy_the_professor.sql';
import m0012 from '../drizzle/0012_striped_meltdown.sql';
import m0013 from '../drizzle/0013_mean_gateway.sql';
import m0014 from '../drizzle/0014_wakeful_killer_shrike.sql';
import m0015 from '../drizzle/0015_bill_templates_and_payments.sql';
import m0016 from '../drizzle/0016_drop_purchases_transaction_id.sql';
import m0017 from '../drizzle/0017_purchase_item_codes_and_payments.sql';
import m0018 from '../drizzle/0018_bill_payments_without_transaction.sql';
import m0019 from '../drizzle/0019_bill_templates_last_business_day.sql';
import m0020 from '../drizzle/0020_bill_payments_grouped.sql';
import m0021 from '../drizzle/0021_bill_barcode_and_attachments.sql';
import m0022 from '../drizzle/0022_account_details.sql';
import journal from '../drizzle/meta/_journal.json';

export default {
  journal,
  migrations: {
    m0000,
    m0001,
    m0002,
    m0003,
    m0004,
    m0005,
    m0006,
    m0007,
    m0008,
    m0009,
    m0010,
    m0011,
    m0012,
    m0013,
    m0014,
    m0015,
    m0016,
    m0017,
    m0018,
    m0019,
    m0020,
    m0021,
    m0022,
  },
};
